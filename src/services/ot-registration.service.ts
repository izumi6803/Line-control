import { Prisma, type OtRegistrationStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentReleaseState } from "./shift.service";
import { ServiceError } from "@/lib/errors";
import { assertCanAccessLine, isAdmin } from "@/lib/permissions";
import type { SessionUser } from "@/lib/auth";
import { timeToMinutes } from "@/lib/date";
import type { OtPlanDTO, OtRegistrationDTO, OtRegistrationGroupDTO, PublicOtInfo } from "@/types";
import { writeAudit } from "./audit";
import { syncLineOtForDate } from "./ot-sync.service";
import {
  cancelPendingBorrowsForLine,
  cancelPendingBorrowsForRegistrations,
} from "./ot-borrow.service";

const planInclude = {
  line: { select: { id: true, code: true, name: true } },
  updatedBy: { select: { fullName: true } },
} satisfies Prisma.DailyOtPlanInclude;

const registrationInclude = {
  employee: { select: { employeeCode: true, fullName: true, status: true } },
  homeLine: { select: { id: true, code: true, name: true } },
  assignedLine: { select: { id: true, code: true, name: true } },
  assignedBy: { select: { fullName: true } },
  otRecord: { select: { startMinute: true, endMinute: true, totalMinutes: true } },
} satisfies Prisma.OtRegistrationInclude;

type PlanWithRelations = Prisma.DailyOtPlanGetPayload<{ include: typeof planInclude }>;
type RegistrationWithRelations = Prisma.OtRegistrationGetPayload<{ include: typeof registrationInclude }>;

function toPlanDto(plan: PlanWithRelations): OtPlanDTO {
  return {
    id: plan.id,
    lineId: plan.lineId,
    lineCode: plan.line.code,
    lineName: plan.line.name,
    plannedMinutes: plan.plannedMinutes,
    startMinute: plan.startMinute,
    note: plan.note,
    updatedAt: plan.updatedAt,
    updatedByName: plan.updatedBy?.fullName ?? null,
  };
}

function toRegistrationDto(registration: RegistrationWithRelations): OtRegistrationDTO {
  return {
    id: registration.id,
    employeeId: registration.employeeId,
    employeeCode: registration.employee.employeeCode,
    fullName: registration.employee.fullName,
    homeLineId: registration.homeLineId,
    homeLineCode: registration.homeLine.code,
    homeLineName: registration.homeLine.name,
    requestedMinutes: registration.requestedMinutes,
    note: registration.note,
    status: registration.status,
    assignedLineId: registration.assignedLineId,
    assignedLineCode: registration.assignedLine?.code ?? null,
    assignedLineName: registration.assignedLine?.name ?? null,
    assignedByName: registration.assignedBy?.fullName ?? null,
    assignedAt: registration.assignedAt,
    otStartMinute: registration.otRecord?.startMinute ?? null,
    otEndMinute: registration.otRecord?.endMinute ?? null,
    otTotalMinutes: registration.otRecord?.totalMinutes ?? null,
    createdAt: registration.createdAt,
  };
}

export async function listOtPlans(date: Date): Promise<OtPlanDTO[]> {
  const plans = await prisma.dailyOtPlan.findMany({
    where: { workDate: date },
    include: planInclude,
    orderBy: { line: { code: "asc" } },
  });
  return plans.map(toPlanDto);
}

export async function getOtPlan(lineId: string, date: Date): Promise<OtPlanDTO | null> {
  const plan = await prisma.dailyOtPlan.findUnique({
    where: { lineId_workDate: { lineId, workDate: date } },
    include: planInclude,
  });
  return plan ? toPlanDto(plan) : null;
}

export async function getPlansForUser(user: SessionUser, date: Date): Promise<OtPlanDTO[]> {
  if (isAdmin(user)) return listOtPlans(date);
  if (!user.lineId) return [];
  const plan = await getOtPlan(user.lineId, date);
  return plan ? [plan] : [];
}

async function findEmployeeByCode(employeeCode: string) {
  const employee = await prisma.employee.findFirst({
    where: {
      employeeCode: employeeCode.trim().toUpperCase(),
      status: { in: ["ACTIVE", "NEW"] },
    },
    include: { homeLine: { select: { code: true, name: true } } },
  });
  if (!employee) {
    throw new ServiceError(404, "Không tìm thấy nhân viên với mã này.");
  }
  return employee;
}

export async function getPublicOtInfo(employeeCode: string): Promise<PublicOtInfo> {
  const release = await getCurrentReleaseState();
  if (!release.released) {
    throw new ServiceError(403, "Thông tin OT hôm nay sẽ được công bố lúc 10:00.");
  }

  const employee = await findEmployeeByCode(employeeCode);

  const [plan, registration, otRecord, todayRecord, historySessions] = await Promise.all([
    getOtPlan(employee.homeLineId, release.today),
    prisma.otRegistration.findUnique({
      where: { employeeId_workDate: { employeeId: employee.id, workDate: release.today } },
      include: registrationInclude,
    }),
    prisma.otRecord.findFirst({
      where: { employeeId: employee.id, otDate: release.today },
      include: { actualLine: { select: { code: true, name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.attendanceRecord.findFirst({
      where: {
        employeeId: employee.id,
        session: { workDate: release.today },
      },
      include: {
        session: { select: { status: true, line: { select: { code: true } } } },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.attendanceSession.findMany({
      where: {
        status: "COMPLETED",
        workDate: { lt: release.today },
        records: { some: { employeeId: employee.id } },
      },
      include: {
        line: { select: { code: true } },
        records: {
          where: { employeeId: employee.id },
          select: { status: true, checkInMinute: true, checkOutMinute: true },
        },
      },
      orderBy: { workDate: "desc" },
      take: 7,
    }),
  ]);

  return {
    employee: {
      employeeCode: employee.employeeCode,
      fullName: employee.fullName,
      lineCode: employee.homeLine.code,
      lineName: employee.homeLine.name,
    },
    plan: plan
      ? {
          plannedMinutes: plan.plannedMinutes,
          startMinute: plan.startMinute,
          note: plan.note,
          updatedAt: plan.updatedAt,
        }
      : null,
    registration: registration
      ? {
          id: registration.id,
          requestedMinutes: registration.requestedMinutes,
          note: registration.note,
          status: registration.status,
          assignedLineCode: registration.assignedLine?.code ?? null,
          assignedLineName: registration.assignedLine?.name ?? null,
          otStartMinute: registration.otRecord?.startMinute ?? null,
          otEndMinute: registration.otRecord?.endMinute ?? null,
          otTotalMinutes: registration.otRecord?.totalMinutes ?? null,
        }
      : null,
    otRecord: otRecord
      ? {
          startMinute: otRecord.startMinute,
          endMinute: otRecord.endMinute,
          totalMinutes: otRecord.totalMinutes,
          lineCode: otRecord.actualLine.code,
          lineName: otRecord.actualLine.name,
        }
      : null,
    attendance: {
      today: todayRecord
        ? {
            status: todayRecord.status,
            checkInMinute: todayRecord.checkInMinute,
            checkOutMinute: todayRecord.checkOutMinute,
          }
        : null,
      history: historySessions.flatMap((session) => {
        const record = session.records[0];
        if (!record) return [];
        return [
          {
            workDate: session.workDate,
            status: record.status,
            checkInMinute: record.checkInMinute,
            checkOutMinute: record.checkOutMinute,
            lineCode: session.line.code,
          },
        ];
      }),
    },
  };
}

export async function registerEmployeeOt(input: {
  employeeCode: string;
  requestedMinutes: number;
  note?: string;
}): Promise<{ status: OtRegistrationStatus }> {
  const release = await getCurrentReleaseState();
  if (!release.released) {
    throw new ServiceError(403, "Thông tin OT hôm nay sẽ được công bố lúc 10:00.");
  }

  const employee = await findEmployeeByCode(input.employeeCode);

  if (input.requestedMinutes < 30 || input.requestedMinutes > 480) {
    throw new ServiceError(400, "Số phút OT phải từ 30 phút đến 8 giờ.");
  }

  const existingOt = await prisma.otRecord.findFirst({
    where: { employeeId: employee.id, otDate: release.today },
  });
  if (existingOt) {
    throw new ServiceError(409, "Bạn đã có bản ghi OT hôm nay, không cần đăng ký thêm.");
  }

  const plan = await getOtPlan(employee.homeLineId, release.today);
  if ((plan?.plannedMinutes ?? 0) > 0) {
    throw new ServiceError(
      409,
      `Line ${employee.homeLine.code} đã có OT hôm nay, không mở đăng ký thêm.`,
    );
  }

  const existing = await prisma.otRegistration.findUnique({
    where: { employeeId_workDate: { employeeId: employee.id, workDate: release.today } },
  });

  if (existing?.status === "ASSIGNED") {
    throw new ServiceError(409, "Bạn đã được một line khác nhận OT hôm nay.");
  }

  const registration = await prisma.$transaction(async (tx) => {
    if (existing) {
      await cancelPendingBorrowsForRegistrations(
        tx,
        [existing.id],
        "Huỷ yêu cầu: nhân viên cập nhật đăng ký OT.",
        null,
      );
    }

    const row = await tx.otRegistration.upsert({
      where: { employeeId_workDate: { employeeId: employee.id, workDate: release.today } },
      create: {
        employeeId: employee.id,
        workDate: release.today,
        homeLineId: employee.homeLineId,
        requestedMinutes: input.requestedMinutes,
        note: input.note?.trim() || null,
        status: "PENDING",
      },
      update: {
        homeLineId: employee.homeLineId,
        requestedMinutes: input.requestedMinutes,
        note: input.note?.trim() || null,
        status: "PENDING",
        assignedLineId: null,
        assignedById: null,
        assignedAt: null,
        otRecordId: null,
      },
    });

    await writeAudit(tx, {
      actorId: null,
      action: existing ? "OT_REGISTRATION_UPDATED" : "OT_REGISTRATION_CREATED",
      entityType: "OT_REGISTRATION",
      entityId: row.id,
      lineId: employee.homeLineId,
      metadata: {
        employeeCode: employee.employeeCode,
        requestedMinutes: input.requestedMinutes,
        homeLineCode: employee.homeLine.code,
      },
    });

    return row;
  });

  return { status: registration.status };
}

export async function cancelEmployeeOt(input: { employeeCode: string }): Promise<void> {
  const release = await getCurrentReleaseState();
  if (!release.released) {
    throw new ServiceError(403, "Thông tin OT hôm nay sẽ được công bố lúc 10:00.");
  }

  const employee = await findEmployeeByCode(input.employeeCode);
  const registration = await prisma.otRegistration.findUnique({
    where: { employeeId_workDate: { employeeId: employee.id, workDate: release.today } },
  });

  if (!registration) throw new ServiceError(404, "Không có đăng ký OT nào cho hôm nay.");
  if (registration.status !== "PENDING") {
    throw new ServiceError(409, "Đăng ký đã được xử lý, không thể tự huỷ.");
  }

  await prisma.$transaction(async (tx) => {
    await cancelPendingBorrowsForRegistrations(
      tx,
      [registration.id],
      "Huỷ yêu cầu: nhân viên huỷ đăng ký OT.",
      null,
    );
    await tx.otRegistration.update({
      where: { id: registration.id },
      data: { status: "CANCELLED" },
    });
    await writeAudit(tx, {
      actorId: null,
      action: "OT_REGISTRATION_CANCELLED",
      entityType: "OT_REGISTRATION",
      entityId: registration.id,
      lineId: employee.homeLineId,
      metadata: { employeeCode: employee.employeeCode },
    });
  });
}

export async function listOtRegistrations(
  user: SessionUser,
  date: Date,
): Promise<OtRegistrationDTO[]> {
  const rows = await prisma.otRegistration.findMany({
    where: { workDate: date, status: { in: ["PENDING", "ASSIGNED"] } },
    include: registrationInclude,
    orderBy: [{ status: "asc" }, { createdAt: "asc" }],
  });
  return rows.map(toRegistrationDto);
}

export async function listRegistrationGroups(date: Date): Promise<{
  pending: OtRegistrationGroupDTO[];
  assigned: OtRegistrationGroupDTO[];
}> {
  const [pendingRows, assignedRows, lines] = await Promise.all([
    prisma.otRegistration.groupBy({
      by: ["homeLineId"],
      where: { workDate: date, status: "PENDING" },
      _count: { _all: true },
    }),
    prisma.otRegistration.groupBy({
      by: ["homeLineId", "assignedLineId"],
      where: { workDate: date, status: "ASSIGNED" },
      _count: { _all: true },
    }),
    prisma.productionLine.findMany({
      select: { id: true, code: true, name: true },
    }),
  ]);

  const lineById = new Map(lines.map((line) => [line.id, line]));

  const pending = pendingRows
    .map<OtRegistrationGroupDTO | null>((row) => {
      const line = lineById.get(row.homeLineId);
      if (!line) return null;
      return {
        homeLineId: line.id,
        homeLineCode: line.code,
        homeLineName: line.name,
        count: row._count._all,
      };
    })
    .filter((row): row is OtRegistrationGroupDTO => row !== null)
    .sort((a, b) => a.homeLineCode.localeCompare(b.homeLineCode));

  const assigned = assignedRows
    .map<OtRegistrationGroupDTO | null>((row) => {
      const home = lineById.get(row.homeLineId);
      const assignedLine = row.assignedLineId ? lineById.get(row.assignedLineId) : null;
      if (!home) return null;
      return {
        homeLineId: home.id,
        homeLineCode: home.code,
        homeLineName: home.name,
        count: row._count._all,
        assignedLineId: assignedLine?.id ?? null,
        assignedLineCode: assignedLine?.code ?? null,
        assignedLineName: assignedLine?.name ?? null,
      };
    })
    .filter((row): row is OtRegistrationGroupDTO => row !== null)
    .sort((a, b) => a.homeLineCode.localeCompare(b.homeLineCode));

  return { pending, assigned };
}

export async function assignRegistrationGroup(
  user: SessionUser,
  input: {
    homeLineId: string;
    actualLineId: string;
    count: number;
    startTime: string;
    endTime: string;
    note?: string;
  },
): Promise<{ assigned: number }> {
  const release = await getCurrentReleaseState();
  if (!release.released) {
    throw new ServiceError(403, "Chưa tới 10:00, chưa thể nhận OT.");
  }

  assertCanAccessLine(user, input.actualLineId);
  if (input.homeLineId === input.actualLineId) {
    throw new ServiceError(400, "Chỉ line khác mới nhận nhân viên đăng ký OT.");
  }
  if (input.count < 1) {
    throw new ServiceError(400, "Số người nhận phải từ 1.");
  }

  const homePlan = await getOtPlan(input.homeLineId, release.today);
  if ((homePlan?.plannedMinutes ?? 0) > 0) {
    throw new ServiceError(409, "Line gốc của nhóm đã có OT, không thể nhận sang line khác.");
  }

  const startMinute = timeToMinutes(input.startTime);
  const endMinute = timeToMinutes(input.endTime);
  if (startMinute === null || endMinute === null || endMinute <= startMinute) {
    throw new ServiceError(400, "Khoảng giờ OT chưa hợp lệ.");
  }
  if (endMinute - startMinute > 720) {
    throw new ServiceError(400, "OT tối đa 12 giờ mỗi ngày.");
  }

  const registrations = await prisma.otRegistration.findMany({
    where: {
      workDate: release.today,
      homeLineId: input.homeLineId,
      status: "PENDING",
    },
    orderBy: { createdAt: "asc" },
    take: input.count,
    include: { employee: { select: { employeeCode: true } } },
  });

  if (registrations.length === 0) {
    throw new ServiceError(409, "Không còn đăng ký nào đang chờ của line này.");
  }
  if (registrations.length < input.count) {
    throw new ServiceError(
      409,
      `Chỉ còn ${registrations.length} đăng ký đang chờ, ít hơn số người muốn nhận.`,
    );
  }

  const employeeIds = registrations.map((registration) => registration.employeeId);
  const conflicts = await prisma.otRecord.findMany({
    where: {
      employeeId: { in: employeeIds },
      otDate: release.today,
      startMinute: { lt: endMinute },
      endMinute: { gt: startMinute },
    },
    select: { employeeId: true },
  });
  if (conflicts.length > 0) {
    throw new ServiceError(409, "Một số nhân viên đã có OT trùng giờ. Tải lại và thử lại.");
  }

  const assigned = await prisma.$transaction(
    async (tx) => {
      let count = 0;
      for (const registration of registrations) {
        const otRecord = await tx.otRecord.create({
          data: {
            employeeId: registration.employeeId,
            otDate: release.today,
            actualLineId: input.actualLineId,
            startMinute,
            endMinute,
            totalMinutes: endMinute - startMinute,
            note: input.note?.trim() || "OT theo đăng ký nhóm của line.",
            source: "REGISTRATION",
            createdById: user.id,
          },
        });

        await tx.otRegistration.update({
          where: { id: registration.id },
          data: {
            status: "ASSIGNED",
            assignedLineId: input.actualLineId,
            assignedById: user.id,
            assignedAt: new Date(),
            otRecordId: otRecord.id,
          },
        });
        count += 1;
      }

      await writeAudit(tx, {
        actorId: user.id,
        action: "OT_REGISTRATION_GROUP_ASSIGNED",
        entityType: "OT_REGISTRATION",
        entityId: input.homeLineId,
        lineId: input.actualLineId,
        metadata: {
          homeLineId: input.homeLineId,
          assigned: count,
          startMinute,
          endMinute,
        },
      });

      return count;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

  return { assigned };
}

export async function setOtPlan(
  user: SessionUser,
  input: { lineId: string; plannedMinutes: number; startMinute: number; note?: string },
): Promise<OtPlanDTO> {
  assertCanAccessLine(user, input.lineId);

  if (input.plannedMinutes < 0 || input.plannedMinutes > 720) {
    throw new ServiceError(400, "Số phút OT phải từ 0 đến 720.");
  }
  if (input.startMinute < 0 || input.startMinute > 1439) {
    throw new ServiceError(400, "Giờ bắt đầu OT không hợp lệ.");
  }
  if (input.plannedMinutes > 0 && input.startMinute + input.plannedMinutes > 24 * 60) {
    throw new ServiceError(400, "Giờ bắt đầu + thời lượng OT vượt quá 24:00.");
  }

  const release = await getCurrentReleaseState();

  const plan = await prisma.$transaction(async (tx) => {
    const row = await tx.dailyOtPlan.upsert({
      where: { lineId_workDate: { lineId: input.lineId, workDate: release.today } },
      create: {
        lineId: input.lineId,
        workDate: release.today,
        plannedMinutes: input.plannedMinutes,
        startMinute: input.startMinute,
        note: input.note?.trim() || null,
        updatedById: user.id,
      },
      update: {
        plannedMinutes: input.plannedMinutes,
        startMinute: input.startMinute,
        note: input.note?.trim() || null,
        updatedById: user.id,
      },
      include: planInclude,
    });

    let cancelled = 0;
    if (input.plannedMinutes > 0) {
      const pending = await tx.otRegistration.findMany({
        where: {
          workDate: release.today,
          homeLineId: input.lineId,
          status: "PENDING",
        },
        select: { id: true, note: true },
      });

      for (const registration of pending) {
        const suffix = "Huỷ: line đã có OT nội bộ.";
        await tx.otRegistration.update({
          where: { id: registration.id },
          data: {
            status: "CANCELLED",
            note: registration.note ? `${registration.note} · ${suffix}` : suffix,
          },
        });
      }
      cancelled = pending.length;

      const cancelledBorrows = await cancelPendingBorrowsForLine(
        tx,
        input.lineId,
        release.today,
        "Huỷ yêu cầu: line đã có OT nội bộ.",
        user.id,
      );
      if (cancelledBorrows > 0) {
        console.info(`[ot-plan] cancelled ${cancelledBorrows} pending OT borrow requests`);
      }
    }

    await writeAudit(tx, {
      actorId: user.id,
      action: "OT_PLAN_UPDATED",
      entityType: "DAILY_OT_PLAN",
      entityId: row.id,
      lineId: input.lineId,
      metadata: {
        workDate: release.todayString,
        plannedMinutes: input.plannedMinutes,
        startMinute: input.startMinute,
        cancelledRegistrations: cancelled,
      },
    });

    return row;
  });

  try {
    await syncLineOtForDate(input.lineId, release.today, user.id);
  } catch (cause) {
    console.error("[ot-plan] line OT sync failed", cause);
  }

  return toPlanDto(plan);
}

export async function assignOtRegistration(
  user: SessionUser,
  registrationId: string,
  input: { actualLineId: string; startTime: string; endTime: string; note?: string },
): Promise<OtRegistrationDTO> {
  const release = await getCurrentReleaseState();
  if (!release.released) {
    throw new ServiceError(403, "Chưa tới 10:00, chưa thể nhận OT.");
  }

  const registration = await prisma.otRegistration.findUnique({
    where: { id: registrationId },
    include: registrationInclude,
  });
  if (!registration) throw new ServiceError(404, "Không tìm thấy đăng ký OT.");
  if (registration.status !== "PENDING") {
    throw new ServiceError(409, "Đăng ký này đã được xử lý.");
  }
  if (registration.workDate.getTime() !== release.today.getTime()) {
    throw new ServiceError(400, "Chỉ nhận OT cho đăng ký của hôm nay.");
  }

  assertCanAccessLine(user, input.actualLineId);
  if (input.actualLineId === registration.homeLineId) {
    throw new ServiceError(400, "Chỉ line khác mới nhận nhân viên đăng ký OT.");
  }

  const homePlan = await getOtPlan(registration.homeLineId, release.today);
  if ((homePlan?.plannedMinutes ?? 0) > 0) {
    throw new ServiceError(409, "Line gốc của nhân viên đã có OT, không thể nhận sang line khác.");
  }

  const startMinute = timeToMinutes(input.startTime);
  const endMinute = timeToMinutes(input.endTime);
  if (startMinute === null || endMinute === null || endMinute <= startMinute) {
    throw new ServiceError(400, "Khoảng giờ OT chưa hợp lệ.");
  }
  if (endMinute - startMinute > 720) {
    throw new ServiceError(400, "OT tối đa 12 giờ mỗi ngày.");
  }

  const overlap = await prisma.otRecord.findFirst({
    where: {
      employeeId: registration.employeeId,
      otDate: release.today,
      startMinute: { lt: endMinute },
      endMinute: { gt: startMinute },
    },
  });
  if (overlap) {
    throw new ServiceError(409, "Nhân viên đã có bản ghi OT trùng khoảng giờ này.");
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const otRecord = await tx.otRecord.create({
        data: {
          employeeId: registration.employeeId,
          otDate: release.today,
          actualLineId: input.actualLineId,
          startMinute,
          endMinute,
          totalMinutes: endMinute - startMinute,
          note: input.note?.trim() || "OT theo đăng ký của nhân viên.",
          source: "REGISTRATION",
          createdById: user.id,
        },
      });

      const row = await tx.otRegistration.update({
        where: { id: registration.id },
        data: {
          status: "ASSIGNED",
          assignedLineId: input.actualLineId,
          assignedById: user.id,
          assignedAt: new Date(),
          otRecordId: otRecord.id,
        },
        include: registrationInclude,
      });

      await writeAudit(tx, {
        actorId: user.id,
        action: "OT_REGISTRATION_ASSIGNED",
        entityType: "OT_REGISTRATION",
        entityId: registration.id,
        lineId: input.actualLineId,
        metadata: {
          employeeCode: registration.employee.employeeCode,
          homeLineId: registration.homeLineId,
          startMinute,
          endMinute,
          totalMinutes: endMinute - startMinute,
        },
      });

      return row;
    });

    return toRegistrationDto(updated);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ServiceError(409, "Đăng ký này vừa được line khác nhận. Tải lại và thử lại.");
    }
    throw error;
  }
}
