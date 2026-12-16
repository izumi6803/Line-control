import { Prisma, type AttendanceStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseDateOnly } from "@/lib/date";
import { ServiceError } from "@/lib/errors";
import { assertCanAccessLine } from "@/lib/permissions";
import type { SessionUser } from "@/lib/auth";
import type { AttendanceSessionDTO } from "@/types";
import { writeAudit } from "./audit";
import { reconcilePoolForLine } from "./pool.service";
import { syncLineOtForDate } from "./ot-sync.service";
import { reconcileExpiredTransfers } from "./transfer.service";

const sessionInclude = {
  line: true,
  completedBy: { select: { fullName: true } },
  records: {
    include: { employee: { include: { homeLine: { select: { code: true } } } } },
    orderBy: { employee: { employeeCode: "asc" } },
  },
} satisfies Prisma.AttendanceSessionInclude;

type SessionWithRelations = Prisma.AttendanceSessionGetPayload<{ include: typeof sessionInclude }>;

type RosterRow = {
  id: string;
  employeeCode: string;
  fullName: string;
  homeLineId: string;
  homeLineCode: string;
};

async function getRoster(lineId: string, date: Date): Promise<RosterRow[]> {
  const [homeEmployees, activeItems] = await Promise.all([
    prisma.employee.findMany({
      where: { homeLineId: lineId, status: { in: ["ACTIVE", "NEW"] } },
      include: { homeLine: { select: { code: true } } },
    }),
    prisma.transferItem.findMany({
      where: {
        status: "ACTIVE",
        request: { status: "APPROVED", startDate: { lte: date }, endDate: { gte: date } },
      },
      include: {
        employee: { include: { homeLine: { select: { code: true } } } },
        request: { select: { requestingLineId: true, providingLineId: true } },
      },
    }),
  ]);

  const outgoingIds = new Set(
    activeItems
      .filter((item) => item.request.providingLineId === lineId)
      .map((item) => item.employeeId),
  );

  const incoming = activeItems
    .filter((item) => item.request.requestingLineId === lineId)
    .map((item) => item.employee);

  const rows: RosterRow[] = [];
  const seen = new Set<string>();

  for (const employee of homeEmployees) {
    if (outgoingIds.has(employee.id)) continue;
    rows.push({
      id: employee.id,
      employeeCode: employee.employeeCode,
      fullName: employee.fullName,
      homeLineId: employee.homeLineId,
      homeLineCode: employee.homeLine.code,
    });
    seen.add(employee.id);
  }

  for (const employee of incoming) {
    if (seen.has(employee.id)) continue;
    if (employee.status === "INACTIVE") continue;
    rows.push({
      id: employee.id,
      employeeCode: employee.employeeCode,
      fullName: employee.fullName,
      homeLineId: employee.homeLineId,
      homeLineCode: employee.homeLine.code,
    });
    seen.add(employee.id);
  }

  rows.sort((a, b) => a.employeeCode.localeCompare(b.employeeCode));
  return rows;
}

type PlanSummary = { plannedMinutes: number; startMinute: number; note: string | null } | null;

async function getPlanSummary(lineId: string, workDate: Date): Promise<PlanSummary> {
  const plan = await prisma.dailyOtPlan.findUnique({
    where: { lineId_workDate: { lineId, workDate } },
    select: { plannedMinutes: true, startMinute: true, note: true },
  });
  return plan ?? null;
}

async function reconcilePoolAfterAttendance(
  lineId: string,
  workDate: Date,
  actorId: string,
  reason: string,
) {
  try {
    await reconcilePoolForLine(lineId, workDate, actorId, reason);
  } catch (cause) {
    console.error(`[attendance] pool reconciliation failed (${reason})`, cause);
  }
}

function toDto(session: SessionWithRelations, otPlan: PlanSummary): AttendanceSessionDTO {
  return {
    id: session.id,
    lineId: session.lineId,
    lineCode: session.line.code,
    lineName: session.line.name,
    requiredHeadcount: session.requiredHeadcount ?? session.line.requiredHeadcount,
    workDate: session.workDate,
    status: session.status,
    completedAt: session.completedAt,
    completedByName: session.completedBy?.fullName ?? null,
    otPlan,
    records: session.records
      .filter((record) => record.employee.status !== "INACTIVE")
      .map((record) => ({
      id: record.id,
      employeeId: record.employeeId,
      employeeCode: record.employee.employeeCode,
      fullName: record.employee.fullName,
      homeLineId: record.employee.homeLineId,
      homeLineCode: record.employee.homeLine.code,
      status: record.status,
      checkInMinute: record.checkInMinute,
      checkOutMinute: record.checkOutMinute,
      note: record.note,
      updatedAt: record.updatedAt,
    })),
  };
}

export async function getAttendanceSession(
  user: SessionUser,
  lineId: string,
  workDate: string,
): Promise<AttendanceSessionDTO> {
  assertCanAccessLine(user, lineId);
  await reconcileExpiredTransfers();
  const date = parseDateOnly(workDate);

  const line = await prisma.productionLine.findUnique({ where: { id: lineId } });
  if (!line) throw new ServiceError(404, "Production line không tồn tại.");

  let session = await prisma.attendanceSession.findUnique({
    where: { lineId_workDate: { lineId, workDate: date } },
    include: sessionInclude,
  });

  if (!session) {
    const roster = await getRoster(lineId, date);
    if (roster.length === 0) {
      throw new ServiceError(
        400,
        "Line này chưa có nhân viên đang làm việc để điểm danh.",
      );
    }

    try {
      await prisma.$transaction(async (tx) => {
        const created = await tx.attendanceSession.create({
          data: {
            lineId,
            workDate: date,
            status: "DRAFT",
            requiredHeadcount: line.requiredHeadcount,
          },
        });
        await tx.attendanceRecord.createMany({
          data: roster.map((employee) => ({
            sessionId: created.id,
            employeeId: employee.id,
            status: "UNKNOWN" as AttendanceStatus,
          })),
        });
        await writeAudit(tx, {
          actorId: user.id,
          action: "ATTENDANCE_DRAFT_CREATED",
          entityType: "ATTENDANCE_SESSION",
          entityId: created.id,
          lineId,
          sessionId: created.id,
          metadata: { workDate, rosterSize: roster.length },
        });
      });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
        throw error;
      }
    }

    session = await prisma.attendanceSession.findUniqueOrThrow({
      where: { lineId_workDate: { lineId, workDate: date } },
      include: sessionInclude,
    });
  }

  if (session.status === "DRAFT") {
    // Archived employees must disappear from the open attendance list as well.
    const inactiveRecords = session.records.filter(
      (record) => record.employee.status === "INACTIVE",
    );
    if (inactiveRecords.length > 0) {
      await prisma.attendanceRecord.deleteMany({
        where: { id: { in: inactiveRecords.map((record) => record.id) } },
      });
      session = await prisma.attendanceSession.findUniqueOrThrow({
        where: { id: session.id },
        include: sessionInclude,
      });
    }

    // A pending loan or a new hire can change the roster after the draft was opened.
    const roster = await getRoster(lineId, date);
    const existingIds = new Set(session.records.map((record) => record.employeeId));
    const missing = roster.filter((employee) => !existingIds.has(employee.id));

    if (missing.length > 0) {
      await prisma.attendanceRecord.createMany({
        data: missing.map((employee) => ({
          sessionId: session!.id,
          employeeId: employee.id,
          status: "UNKNOWN" as AttendanceStatus,
        })),
        skipDuplicates: true,
      });

      session = await prisma.attendanceSession.findUniqueOrThrow({
        where: { id: session.id },
        include: sessionInclude,
      });
    }
  }

  return toDto(session, await getPlanSummary(lineId, date));
}

export async function updateSessionHeadcount(
  user: SessionUser,
  sessionId: string,
  requiredHeadcount: number,
): Promise<{ requiredHeadcount: number }> {
  const session = await prisma.attendanceSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      lineId: true,
      workDate: true,
      requiredHeadcount: true,
      line: { select: { requiredHeadcount: true } },
    },
  });
  if (!session) throw new ServiceError(404, "Không tìm thấy phiên điểm danh.");
  assertCanAccessLine(user, session.lineId);

  await prisma.$transaction(async (tx) => {
    await tx.attendanceSession.update({
      where: { id: session.id },
      data: { requiredHeadcount },
    });
    // Leader adjusts their own line; previous sessions keep their snapshots, new sessions inherit this target.
    await tx.productionLine.update({
      where: { id: session.lineId },
      data: { requiredHeadcount },
    });
    await writeAudit(tx, {
      actorId: user.id,
      action: "ATTENDANCE_HEADCOUNT_CHANGED",
      entityType: "ATTENDANCE_SESSION",
      entityId: session.id,
      lineId: session.lineId,
      sessionId: session.id,
      metadata: {
        workDate: session.workDate,
        before: session.requiredHeadcount ?? session.line.requiredHeadcount,
        after: requiredHeadcount,
      },
    });
    await writeAudit(tx, {
      actorId: user.id,
      action: "LINE_HEADCOUNT_CHANGED",
      entityType: "PRODUCTION_LINE",
      entityId: session.lineId,
      lineId: session.lineId,
      metadata: {
        before: session.line.requiredHeadcount,
        after: requiredHeadcount,
        sourceSessionId: session.id,
      },
    });
  });

  await reconcilePoolAfterAttendance(
    session.lineId,
    session.workDate,
    user.id,
    "ATTENDANCE_HEADCOUNT_CHANGED",
  );

  return { requiredHeadcount };
}

export async function saveAttendanceDraft(
  user: SessionUser,
  sessionId: string,
  records: { employeeId: string; status: AttendanceStatus; note?: string }[],
): Promise<{ saved: number }> {
  const session = await prisma.attendanceSession.findUnique({
    where: { id: sessionId },
    include: { line: true, records: true },
  });
  if (!session) throw new ServiceError(404, "Không tìm thấy phiên điểm danh.");
  assertCanAccessLine(user, session.lineId);

  if (session.status === "COMPLETED") {
    throw new ServiceError(409, "Phiên đã chốt. Mở lại phiên trước khi sửa.");
  }

  const recordByEmployee = new Map(session.records.map((record) => [record.employeeId, record]));

  await prisma.$transaction(async (tx) => {
    for (const input of records) {
      const current = recordByEmployee.get(input.employeeId);
      if (!current) {
        throw new ServiceError(400, "Có nhân viên không thuộc phiên điểm danh này.");
      }

      if (current.status === input.status && (current.note ?? "") === (input.note ?? "")) {
        continue;
      }

      await tx.attendanceRecord.update({
        where: { id: current.id },
        data: {
          status: input.status,
          note: input.note?.trim() || null,
          updatedById: user.id,
        },
      });

      await writeAudit(tx, {
        actorId: user.id,
        action: "ATTENDANCE_RECORD_UPDATED",
        entityType: "ATTENDANCE_RECORD",
        entityId: current.id,
        lineId: session.lineId,
        sessionId: session.id,
        metadata: {
          employeeId: input.employeeId,
          from: current.status,
          to: input.status,
        },
      });
    }
  });

  await reconcilePoolAfterAttendance(
    session.lineId,
    session.workDate,
    user.id,
    "ATTENDANCE_DRAFT_SAVED",
  );

  return { saved: records.length };
}

export async function completeAttendance(
  user: SessionUser,
  sessionId: string,
  note?: string,
): Promise<AttendanceSessionDTO> {
  const session = await prisma.attendanceSession.findUnique({
    where: { id: sessionId },
    include: { records: true, line: true },
  });
  if (!session) throw new ServiceError(404, "Không tìm thấy phiên điểm danh.");
  assertCanAccessLine(user, session.lineId);

  if (session.status === "COMPLETED") {
    throw new ServiceError(409, "Phiên điểm danh này đã được chốt.");
  }
  if (session.records.length === 0) {
    throw new ServiceError(400, "Phiên điểm danh chưa có nhân viên nào.");
  }

  const unknown = session.records.filter((record) => record.status === "UNKNOWN").length;
  if (unknown > 0) {
    throw new ServiceError(
      400,
      `Còn ${unknown} nhân viên chưa xác nhận. Cần chọn trạng thái cho tất cả trước khi chốt.`,
    );
  }

  const updated = await prisma.$transaction(
    async (tx) => {
      const completed = await tx.attendanceSession.update({
        where: { id: session.id },
        data: { status: "COMPLETED", completedAt: new Date(), completedById: user.id },
        include: sessionInclude,
      });

      await writeAudit(tx, {
        actorId: user.id,
        action: "ATTENDANCE_COMPLETED",
        entityType: "ATTENDANCE_SESSION",
        entityId: session.id,
        lineId: session.lineId,
        sessionId: session.id,
        metadata: {
          workDate: session.workDate.toISOString().slice(0, 10),
          present: session.records.filter((record) => record.status === "PRESENT").length,
          absent: session.records.filter((record) => record.status === "ABSENT").length,
          leave: session.records.filter((record) => record.status === "LEAVE").length,
          note: note?.trim() || null,
        },
      });

      return completed;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

  await reconcilePoolAfterAttendance(
    session.lineId,
    session.workDate,
    user.id,
    "ATTENDANCE_COMPLETED",
  );

  try {
    await syncLineOtForDate(session.lineId, session.workDate, user.id);
  } catch (cause) {
    console.error("[attendance] line OT sync failed after complete", cause);
  }

  return toDto(updated, await getPlanSummary(session.lineId, session.workDate));
}

export async function reopenAttendance(
  user: SessionUser,
  sessionId: string,
  note?: string,
): Promise<AttendanceSessionDTO> {
  const session = await prisma.attendanceSession.findUnique({
    where: { id: sessionId },
    include: { line: true },
  });
  if (!session) throw new ServiceError(404, "Không tìm thấy phiên điểm danh.");
  assertCanAccessLine(user, session.lineId);

  if (session.status !== "COMPLETED") {
    throw new ServiceError(409, "Chỉ phiên đã chốt mới cần mở lại.");
  }

  const updated = await prisma.$transaction(async (tx) => {
    const reopened = await tx.attendanceSession.update({
      where: { id: session.id },
      data: { status: "DRAFT", completedAt: null, completedById: null },
      include: sessionInclude,
    });

    await writeAudit(tx, {
      actorId: user.id,
      action: "ATTENDANCE_REOPENED",
      entityType: "ATTENDANCE_SESSION",
      entityId: session.id,
      lineId: session.lineId,
      sessionId: session.id,
      metadata: {
        previousCompletedAt: session.completedAt?.toISOString() ?? null,
        note: note?.trim() || null,
      },
    });

    return reopened;
  });

  await reconcilePoolAfterAttendance(
    session.lineId,
    session.workDate,
    user.id,
    "ATTENDANCE_REOPENED",
  );

  try {
    await syncLineOtForDate(session.lineId, session.workDate, user.id);
  } catch (cause) {
    console.error("[attendance] line OT sync failed after reopen", cause);
  }

  return toDto(updated, await getPlanSummary(session.lineId, session.workDate));
}

export async function getSessionHistory(sessionId: string) {
  return prisma.auditLog.findMany({
    where: { sessionId },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: { actor: { select: { fullName: true } } },
  });
}
