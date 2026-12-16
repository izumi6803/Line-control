import { AttendanceStatus, OtRecordSource } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "./audit";

export type OtSyncResult = {
  created: number;
  updated: number;
  removed: number;
};

/**
 * Keeps auto-generated OT records aligned with the line's OT plan and the
 * completed attendance session. Manual/registration OT records are never touched.
 */
export async function syncLineOtForDate(
  lineId: string,
  date: Date,
  actorId?: string | null,
): Promise<OtSyncResult> {
  const [plan, session, autoRecords, line] = await Promise.all([
    prisma.dailyOtPlan.findUnique({
      where: { lineId_workDate: { lineId, workDate: date } },
    }),
    prisma.attendanceSession.findUnique({
      where: { lineId_workDate: { lineId, workDate: date } },
      include: { records: true },
    }),
    prisma.otRecord.findMany({
      where: { otDate: date, actualLineId: lineId, source: OtRecordSource.LINE_PLAN },
      select: { id: true, employeeId: true },
    }),
    prisma.productionLine.findUnique({
      where: { id: lineId },
      select: { id: true, code: true },
    }),
  ]);

  if (!line) return { created: 0, updated: 0, removed: 0 };

  const shouldApply =
    Boolean(plan) &&
    (plan?.plannedMinutes ?? 0) > 0 &&
    session?.status === "COMPLETED";

  if (shouldApply && plan) {
    const endMinute = plan.startMinute + plan.plannedMinutes;
    if (endMinute > 24 * 60) {
      throw new Error("Giờ bắt đầu + thời lượng OT vượt quá 24:00.");
    }
  }

  const presentIds = new Set(
    (session?.records ?? [])
      .filter((record) => record.status === AttendanceStatus.PRESENT)
      .map((record) => record.employeeId),
  );

  const autoByEmployee = new Map(autoRecords.map((record) => [record.employeeId, record]));
  const toRemove = autoRecords.filter(
    (record) => !shouldApply || !presentIds.has(record.employeeId),
  );
  const toUpdate = shouldApply
    ? [...autoByEmployee.values()].filter((record) => presentIds.has(record.employeeId))
    : [];

  const missingEmployeeIds = [...presentIds].filter((employeeId) => !autoByEmployee.has(employeeId));
  const existingOther =
    missingEmployeeIds.length > 0
      ? await prisma.otRecord.findMany({
          where: {
            otDate: date,
            employeeId: { in: missingEmployeeIds },
            source: { not: OtRecordSource.LINE_PLAN },
          },
          select: { employeeId: true },
        })
      : [];
  const skipped = new Set(existingOther.map((record) => record.employeeId));
  const toCreate = shouldApply
    ? missingEmployeeIds.filter((employeeId) => !skipped.has(employeeId))
    : [];

  if (toRemove.length === 0 && toUpdate.length === 0 && toCreate.length === 0) {
    return { created: 0, updated: 0, removed: 0 };
  }

  const creatorId =
    actorId ??
    (
      await prisma.user.findFirst({
        where: { lineId, role: "LEADER", isActive: true },
        select: { id: true },
      })
    )?.id ??
    (
      await prisma.user.findFirst({
        where: { role: "LEADER", isActive: true },
        select: { id: true },
      })
    )?.id;

  if (shouldApply && plan && toCreate.length > 0 && !creatorId) {
    throw new Error("Không xác định được người tạo bản ghi OT.");
  }

  const result = await prisma.$transaction(async (tx) => {
    if (toRemove.length > 0) {
      await tx.otRecord.deleteMany({
        where: { id: { in: toRemove.map((record) => record.id) } },
      });
    }

    if (shouldApply && plan) {
      for (const record of toUpdate) {
        await tx.otRecord.update({
          where: { id: record.id },
          data: {
            startMinute: plan.startMinute,
            endMinute: plan.startMinute + plan.plannedMinutes,
            totalMinutes: plan.plannedMinutes,
            actualLineId: lineId,
            note: "OT tự động theo lịch line.",
          },
        });
      }

      if (toCreate.length > 0) {
        await tx.otRecord.createMany({
          data: toCreate.map((employeeId) => ({
            employeeId,
            otDate: date,
            actualLineId: lineId,
            startMinute: plan.startMinute,
            endMinute: plan.startMinute + plan.plannedMinutes,
            totalMinutes: plan.plannedMinutes,
            note: "OT tự động theo lịch line.",
            source: OtRecordSource.LINE_PLAN,
            createdById: creatorId!,
          })),
        });
      }
    }

    await writeAudit(tx, {
      actorId: actorId ?? null,
      action: "OT_LINE_SYNCED",
      entityType: "PRODUCTION_LINE",
      entityId: lineId,
      lineId,
      metadata: {
        workDate: date.toISOString().slice(0, 10),
        plannedMinutes: plan?.plannedMinutes ?? 0,
        created: toCreate.length,
        updated: toUpdate.length,
        removed: toRemove.length,
        skippedExistingOt: skipped.size,
      },
    });

    return { created: toCreate.length, updated: toUpdate.length, removed: toRemove.length };
  });

  return result;
}
