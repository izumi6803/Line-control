import { Prisma, type OtBorrowStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentReleaseState } from "./shift.service";
import { minutesToTime, timeToMinutes } from "@/lib/date";
import { ServiceError } from "@/lib/errors";
import { assertCanAccessLine, isAdmin } from "@/lib/permissions";
import type { SessionUser } from "@/lib/auth";
import type {
  BorrowableRegistrationDTO,
  OtBorrowRequestDTO,
} from "@/types";
import { writeAudit } from "./audit";
import { notifyLine } from "./push.service";

async function getPlannedMinutes(lineId: string, date: Date): Promise<number> {
  const plan = await prisma.dailyOtPlan.findUnique({
    where: { lineId_workDate: { lineId, workDate: date } },
    select: { plannedMinutes: true },
  });
  return plan?.plannedMinutes ?? 0;
}

/** Cancel requests that contain one of the registrations being cancelled/edited. */
export async function cancelPendingBorrowsForRegistrations(
  tx: Prisma.TransactionClient,
  registrationIds: string[],
  reason: string,
  actorId: string | null,
): Promise<number> {
  if (registrationIds.length === 0) return 0;

  const requests = await tx.otBorrowRequest.findMany({
    where: {
      status: "PENDING",
      items: { some: { registrationId: { in: registrationIds } } },
    },
    select: { id: true, homeLineId: true },
  });
  if (requests.length === 0) return 0;

  for (const request of requests) {
    await tx.otBorrowItem.updateMany({
      where: { requestId: request.id },
      data: { status: "CANCELLED" },
    });
    await tx.otBorrowRequest.update({
      where: { id: request.id },
      data: { status: "CANCELLED", decidedAt: new Date(), note: reason },
    });
    await writeAudit(tx, {
      actorId,
      action: "OT_BORROW_CANCELLED",
      entityType: "OT_BORROW_REQUEST",
      entityId: request.id,
      lineId: request.homeLineId,
      metadata: { reason, registrationIds },
    });
  }

  return requests.length;
}

/** Cancel pending OT borrow requests when a line gets its own OT plan. */
export async function cancelPendingBorrowsForLine(
  tx: Prisma.TransactionClient,
  lineId: string,
  workDate: Date,
  reason: string,
  actorId: string | null,
): Promise<number> {
  const requests = await tx.otBorrowRequest.findMany({
    where: {
      workDate,
      status: "PENDING",
      OR: [{ homeLineId: lineId }, { requestingLineId: lineId }],
    },
    select: { id: true, homeLineId: true },
  });
  if (requests.length === 0) return 0;

  for (const request of requests) {
    await tx.otBorrowItem.updateMany({
      where: { requestId: request.id },
      data: { status: "CANCELLED" },
    });
    await tx.otBorrowRequest.update({
      where: { id: request.id },
      data: { status: "CANCELLED", decidedAt: new Date(), note: reason },
    });
    await writeAudit(tx, {
      actorId,
      action: "OT_BORROW_CANCELLED",
      entityType: "OT_BORROW_REQUEST",
      entityId: request.id,
      lineId: request.homeLineId,
      metadata: { reason },
    });
  }

  return requests.length;
}

const borrowInclude = {
  homeLine: { select: { id: true, code: true, name: true } },
  requestingLine: { select: { id: true, code: true, name: true } },
  requestedBy: { select: { fullName: true } },
  decidedBy: { select: { fullName: true } },
  items: {
    include: {
      registration: {
        include: {
          employee: {
            include: { skill: { select: { name: true } } },
          },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  },
} satisfies Prisma.OtBorrowRequestInclude;

type BorrowWithRelations = Prisma.OtBorrowRequestGetPayload<{ include: typeof borrowInclude }>;

function toDto(request: BorrowWithRelations): OtBorrowRequestDTO {
  return {
    id: request.id,
    workDate: request.workDate,
    homeLineId: request.homeLineId,
    homeLineCode: request.homeLine.code,
    homeLineName: request.homeLine.name,
    requestingLineId: request.requestingLineId,
    requestingLineCode: request.requestingLine.code,
    requestingLineName: request.requestingLine.name,
    requestedByName: request.requestedBy.fullName,
    decidedByName: request.decidedBy?.fullName ?? null,
    status: request.status,
    startMinute: request.startMinute,
    endMinute: request.endMinute,
    note: request.note,
    decidedAt: request.decidedAt,
    createdAt: request.createdAt,
    items: request.items.map((item) => ({
      registrationId: item.registrationId,
      employeeId: item.registration.employeeId,
      employeeCode: item.registration.employee.employeeCode,
      fullName: item.registration.employee.fullName,
      skillName: item.registration.employee.skill?.name ?? null,
      station: item.registration.employee.station,
      requestedMinutes: item.registration.requestedMinutes,
      status: item.status,
    })),
  };
}

export async function listOtBorrowRequests(
  user: SessionUser,
  date: Date,
): Promise<OtBorrowRequestDTO[]> {
  if (!isAdmin(user) && !user.lineId) return [];

  const rows = await prisma.otBorrowRequest.findMany({
    where: {
      workDate: date,
      status: { in: ["PENDING", "APPROVED"] },
      ...(isAdmin(user)
        ? {}
        : {
            OR: [
              { homeLineId: user.lineId ?? "" },
              { requestingLineId: user.lineId ?? "" },
            ],
          }),
    },
    include: borrowInclude,
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 50,
  });

  return rows.map(toDto);
}

export async function listBorrowableRegistrations(
  user: SessionUser,
  homeLineId: string,
  date: Date,
): Promise<BorrowableRegistrationDTO[]> {
  if (!isAdmin(user) && user.lineId === homeLineId) {
    throw new ServiceError(400, "Chỉ có thể xem nhân viên đăng ký của line khác.");
  }

  const [line, plannedMinutes] = await Promise.all([
    prisma.productionLine.findUnique({ where: { id: homeLineId } }),
    getPlannedMinutes(homeLineId, date),
  ]);
  if (!line) throw new ServiceError(404, "Line không tồn tại.");
  if (plannedMinutes > 0) return [];

  const registrations = await prisma.otRegistration.findMany({
    where: {
      homeLineId,
      workDate: date,
      status: "PENDING",
      assignedLineId: null,
      otRecordId: null,
      employee: { status: { in: ["ACTIVE", "NEW"] } },
    },
    include: {
      employee: {
        include: { skill: { select: { name: true } } },
      },
    },
    orderBy: { employee: { fullName: "asc" } },
  });

  if (registrations.length === 0) return [];

  const activeItems = await prisma.otBorrowItem.findMany({
    where: {
      registrationId: { in: registrations.map((registration) => registration.id) },
      request: { status: "PENDING" },
    },
    select: { registrationId: true },
  });
  const reserved = new Set(activeItems.map((item) => item.registrationId));

  return registrations
    .filter((registration) => !reserved.has(registration.id))
    .map((registration) => ({
      registrationId: registration.id,
      employeeId: registration.employeeId,
      employeeCode: registration.employee.employeeCode,
      fullName: registration.employee.fullName,
      skillName: registration.employee.skill?.name ?? null,
      station: registration.employee.station,
      requestedMinutes: registration.requestedMinutes,
    }));
}

export async function createOtBorrowRequest(
  user: SessionUser,
  input: {
    homeLineId: string;
    requestingLineId?: string;
    registrationIds: string[];
    startTime: string;
    endTime: string;
    note?: string;
  },
): Promise<OtBorrowRequestDTO> {
  const release = await getCurrentReleaseState();
  if (!release.released) {
    throw new ServiceError(403, "Chưa tới 10:00, chưa thể gửi yêu cầu mượn OT.");
  }

  const requestingLineId = input.requestingLineId ?? user.lineId;
  if (!requestingLineId) {
    throw new ServiceError(400, "Tài khoản chưa được gán line để mượn OT.");
  }
  assertCanAccessLine(user, requestingLineId);
  if (requestingLineId === input.homeLineId) {
    throw new ServiceError(400, "Line nhận OT phải khác line đăng ký.");
  }

  const registrationIds = [...new Set(input.registrationIds)];
  if (registrationIds.length === 0) {
    throw new ServiceError(400, "Chọn ít nhất một nhân viên đăng ký OT.");
  }
  if (registrationIds.length > 50) {
    throw new ServiceError(400, "Mỗi yêu cầu chỉ được chọn tối đa 50 nhân viên.");
  }

  const startMinute = timeToMinutes(input.startTime);
  const endMinute = timeToMinutes(input.endTime);
  if (startMinute === null || endMinute === null || endMinute <= startMinute) {
    throw new ServiceError(400, "Khoảng giờ OT chưa hợp lệ.");
  }
  if (endMinute - startMinute > 720) {
    throw new ServiceError(400, "OT tối đa 12 giờ mỗi ngày.");
  }

  const plannedMinutes = await getPlannedMinutes(input.homeLineId, release.today);
  if (plannedMinutes > 0) {
    throw new ServiceError(409, "Line đăng ký đã có OT nội bộ, không thể mượn OT.");
  }

  const registrations = await prisma.otRegistration.findMany({
    where: {
      id: { in: registrationIds },
      homeLineId: input.homeLineId,
      workDate: release.today,
      status: "PENDING",
      assignedLineId: null,
      otRecordId: null,
    },
    include: { employee: { select: { fullName: true } } },
  });
  if (registrations.length !== registrationIds.length) {
    throw new ServiceError(409, "Một số đăng ký không còn khả dụng. Tải lại và chọn lại.");
  }

  const existingItems = await prisma.otBorrowItem.findMany({
    where: {
      registrationId: { in: registrationIds },
      request: { status: "PENDING" },
    },
    select: { registrationId: true },
  });
  if (existingItems.length > 0) {
    throw new ServiceError(409, "Một số nhân viên đang được line khác yêu cầu. Tải lại và chọn lại.");
  }

  const employeeIds = registrations.map((registration) => registration.employeeId);
  const existingOt = await prisma.otRecord.findMany({
    where: { employeeId: { in: employeeIds }, otDate: release.today },
    select: { employeeId: true },
  });
  if (existingOt.length > 0) {
    throw new ServiceError(409, "Một số nhân viên đã có OT hôm nay.");
  }

  const created = await prisma.$transaction(async (tx) => {
    const request = await tx.otBorrowRequest.create({
      data: {
        workDate: release.today,
        homeLineId: input.homeLineId,
        requestingLineId,
        requestedById: user.id,
        status: "PENDING",
        startMinute,
        endMinute,
        note: input.note?.trim() || null,
        items: {
          create: registrationIds.map((registrationId) => ({ registrationId })),
        },
      },
      include: borrowInclude,
    });

    await writeAudit(tx, {
      actorId: user.id,
      action: "OT_BORROW_REQUESTED",
      entityType: "OT_BORROW_REQUEST",
      entityId: request.id,
      lineId: input.homeLineId,
      metadata: {
        workDate: release.todayString,
        requestingLineId,
        count: registrationIds.length,
        startMinute,
        endMinute,
      },
    });

    return request;
  });

  await notifyLine(input.homeLineId, {
    title: "Yêu cầu mượn OT mới",
    body: `${created.requestingLine.name} muốn mượn ${registrationIds.length} người OT lúc ${input.startTime}–${input.endTime}.`,
    url: "/ot-coordination",
  }).catch((error) => console.error("[push] borrow requested", error));

  return toDto(created);
}

export async function decideOtBorrowRequest(
  user: SessionUser,
  id: string,
  input: { action: "approve" | "reject" | "cancel"; note?: string },
): Promise<OtBorrowRequestDTO> {
  const release = await getCurrentReleaseState();
  if (!release.released) {
    throw new ServiceError(403, "Chưa tới 10:00, chưa thể xử lý yêu cầu mượn OT.");
  }

  const request = await prisma.otBorrowRequest.findUnique({
    where: { id },
    include: borrowInclude,
  });
  if (!request) throw new ServiceError(404, "Không tìm thấy yêu cầu mượn OT.");
  if (request.workDate.getTime() !== release.today.getTime()) {
    throw new ServiceError(409, "Yêu cầu này không thuộc ngày OT hiện tại.");
  }
  if (request.status !== "PENDING") {
    throw new ServiceError(409, "Yêu cầu này đã được xử lý.");
  }

  const isHome = user.lineId === request.homeLineId;
  const isRequester = user.lineId === request.requestingLineId;
  const admin = isAdmin(user);

  if (input.action === "cancel") {
    if (!admin && !isRequester) {
      throw new ServiceError(403, "Chỉ line gửi yêu cầu mới được huỷ.");
    }
  } else if (!admin && !isHome) {
    throw new ServiceError(403, "Chỉ Leader của line đăng ký mới được duyệt yêu cầu này.");
  }

  if (input.action === "reject" || input.action === "cancel") {
    const nextStatus: OtBorrowStatus = input.action === "reject" ? "REJECTED" : "CANCELLED";
    const updated = await prisma.$transaction(async (tx) => {
      await tx.otBorrowItem.updateMany({
        where: { requestId: id },
        data: { status: nextStatus },
      });
      const row = await tx.otBorrowRequest.update({
        where: { id },
        data: {
          status: nextStatus,
          decidedById: user.id,
          decidedAt: new Date(),
          note: input.note?.trim() || request.note,
        },
        include: borrowInclude,
      });
      await writeAudit(tx, {
        actorId: user.id,
        action: input.action === "reject" ? "OT_BORROW_REJECTED" : "OT_BORROW_CANCELLED",
        entityType: "OT_BORROW_REQUEST",
        entityId: id,
        lineId: request.homeLineId,
        metadata: { count: request.items.length, note: input.note?.trim() || null },
      });
      return row;
    });
    await notifyLine(request.requestingLineId, {
      title: input.action === "reject" ? "Yêu cầu mượn OT bị từ chối" : "Yêu cầu mượn OT đã huỷ",
      body: `${request.homeLine.name} · ${request.items.length} người · ${minutesToTime(request.startMinute)}–${minutesToTime(request.endMinute)}.`,
      url: "/ot-coordination",
    }).catch((error) => console.error("[push] borrow rejected", error));
    return toDto(updated);
  }

  const registrationIds = request.items.map((item) => item.registrationId);
  const registrations = await prisma.otRegistration.findMany({
    where: { id: { in: registrationIds } },
    include: { employee: { select: { employeeCode: true, fullName: true } } },
  });
  if (
    registrations.length !== registrationIds.length ||
    registrations.some((registration) => registration.status !== "PENDING" || registration.otRecordId)
  ) {
    throw new ServiceError(409, "Một số đăng ký đã thay đổi. Từ chối yêu cầu và yêu cầu gửi lại.");
  }

  const plannedMinutes = await getPlannedMinutes(request.homeLineId, request.workDate);
  if (plannedMinutes > 0) {
    throw new ServiceError(409, "Line đăng ký đã có OT nội bộ, không thể duyệt mượn OT.");
  }

  const employeeIds = registrations.map((registration) => registration.employeeId);
  const conflict = await prisma.otRecord.findFirst({
    where: {
      employeeId: { in: employeeIds },
      otDate: request.workDate,
      startMinute: { lt: request.endMinute },
      endMinute: { gt: request.startMinute },
    },
  });
  if (conflict) {
    throw new ServiceError(409, "Một số nhân viên đã có OT trùng giờ.");
  }

  try {
    const updated = await prisma.$transaction(
      async (tx) => {
        for (const item of request.items) {
          const registration = registrations.find((row) => row.id === item.registrationId)!;
          const otRecord = await tx.otRecord.create({
            data: {
              employeeId: registration.employeeId,
              otDate: request.workDate,
              actualLineId: request.requestingLineId,
              startMinute: request.startMinute,
              endMinute: request.endMinute,
              totalMinutes: request.endMinute - request.startMinute,
              note: request.note?.trim() || "OT theo yêu cầu mượn của line.",
              source: "REGISTRATION",
              createdById: user.id,
            },
          });

          await tx.otRegistration.update({
            where: { id: registration.id },
            data: {
              status: "ASSIGNED",
              assignedLineId: request.requestingLineId,
              assignedById: user.id,
              assignedAt: new Date(),
              otRecordId: otRecord.id,
            },
          });
        }

        await tx.otBorrowItem.updateMany({
          where: { requestId: id },
          data: { status: "APPROVED" },
        });
        const row = await tx.otBorrowRequest.update({
          where: { id },
          data: {
            status: "APPROVED",
            decidedById: user.id,
            decidedAt: new Date(),
            note: input.note?.trim() || request.note,
          },
          include: borrowInclude,
        });

        await writeAudit(tx, {
          actorId: user.id,
          action: "OT_BORROW_APPROVED",
          entityType: "OT_BORROW_REQUEST",
          entityId: id,
          lineId: request.requestingLineId,
          metadata: {
            homeLineId: request.homeLineId,
            count: request.items.length,
            startMinute: request.startMinute,
            endMinute: request.endMinute,
          },
        });

        return row;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    await notifyLine(request.requestingLineId, {
      title: "Yêu cầu mượn OT đã được duyệt",
      body: `${request.homeLine.name} đã duyệt ${request.items.length} người cho ${request.requestingLine.name}.`,
      url: "/ot-coordination",
    }).catch((error) => console.error("[push] borrow approved", error));

    return toDto(updated);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ServiceError(409, "Một nhân viên vừa được nhận OT ở yêu cầu khác. Tải lại.");
    }
    throw error;
  }
}
