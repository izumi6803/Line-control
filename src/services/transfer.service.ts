import { Prisma, type TransferStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { addDays, parseDateOnly, todayDateOnly } from "@/lib/date";
import { getOtReleaseState } from "@/lib/ot-window";
import { getShiftMode } from "./shift.service";
import { SHIFTS } from "@/lib/shift";
import { ServiceError } from "@/lib/errors";
import { assertCanAccessLine, isAdmin } from "@/lib/permissions";
import type { SessionUser } from "@/lib/auth";
import type { TransferRequestDTO } from "@/types";
import { writeAudit } from "./audit";
import { notifyLine } from "./push.service";

const transferInclude = {
  requestingLine: true,
  providingLine: true,
  requestedBy: { select: { fullName: true } },
  decidedBy: { select: { fullName: true } },
  items: {
    include: { employee: { include: { homeLine: { select: { code: true } } } } },
    orderBy: { createdAt: "asc" },
  },
} satisfies Prisma.TransferRequestInclude;

type TransferWithRelations = Prisma.TransferRequestGetPayload<{ include: typeof transferInclude }>;

function toDto(request: TransferWithRelations): TransferRequestDTO {
  return {
    id: request.id,
    requestingLineId: request.requestingLineId,
    requestingLineName: request.requestingLine.name,
    requestingLineCode: request.requestingLine.code,
    providingLineId: request.providingLineId,
    providingLineName: request.providingLine.name,
    providingLineCode: request.providingLine.code,
    requestedById: request.requestedById,
    requestedByName: request.requestedBy.fullName,
    decidedByName: request.decidedBy?.fullName ?? null,
    status: request.status,
    reason: request.reason,
    startDate: request.startDate,
    endDate: request.endDate,
    requestedCount: request.requestedCount,
    note: request.note,
    decidedAt: request.decidedAt,
    completedAt: request.completedAt,
    createdAt: request.createdAt,
    items: request.items.map((item) => ({
      id: item.id,
      employeeId: item.employeeId,
      employeeCode: item.employee.employeeCode,
      fullName: item.employee.fullName,
      status: item.status,
      homeLineCode: item.employee.homeLine.code,
    })),
  };
}

/**
 * Borrowing is for one shift/day. At the end of the day shift (14:00
 * Asia/Saigon) or when a later day starts, active items return automatically.
 * This is lazy reconciliation on read; no cron is required for the MVP.
 */
export async function reconcileExpiredTransfers(now = new Date()): Promise<number> {
  const mode = await getShiftMode();
  const release = getOtReleaseState(now, mode);

  // Day shift ends at 14:00 on the same date. Night shift runs 22:00–06:00,
  // so a request for date D stays active until 06:00 on D+1.
  let cutoff = release.today;
  let sameDayExpired = false;
  if (mode === "NIGHT" && release.minutes < 6 * 60) {
    cutoff = addDays(release.today, -1);
  } else if (mode === "DAY" && release.minutes >= SHIFTS.DAY.endMinute) {
    sameDayExpired = true;
  }

  const expired = await prisma.transferRequest.findMany({
    where: {
      status: "APPROVED",
      items: { some: { status: "ACTIVE" } },
      OR: [
        { endDate: { lt: cutoff } },
        ...(sameDayExpired ? [{ endDate: release.today }] : []),
      ],
    },
    select: { id: true, providingLineId: true, requestingLineId: true },
  });

  for (const request of expired) {
    await prisma.$transaction(async (tx) => {
      await tx.transferItem.updateMany({
        where: { requestId: request.id, status: "ACTIVE" },
        data: { status: "RETURNED", returnedAt: now },
      });
      await tx.transferRequest.update({
        where: { id: request.id },
        data: { status: "COMPLETED", completedAt: now },
      });
      await writeAudit(tx, {
        actorId: null,
        action: "TRANSFER_AUTO_RETURNED",
        entityType: "TRANSFER_REQUEST",
        entityId: request.id,
        lineId: request.providingLineId,
        metadata: {
          reason: "Hết ca/ngày mượn, tự trả về line gốc.",
          requestingLineId: request.requestingLineId,
          at: release.todayString,
        },
      });
    });
  }

  return expired.length;
}

export async function listTransfers(
  user: SessionUser,
  filters: { status?: TransferStatus; take?: number } = {},
): Promise<TransferRequestDTO[]> {
  await reconcileExpiredTransfers();
  const where: Prisma.TransferRequestWhereInput = {};
  if (filters.status) where.status = filters.status;

  if (!isAdmin(user)) {
    if (!user.lineId) return [];
    const today = todayDateOnly();
    where.OR = [
      { requestingLineId: user.lineId },
      { providingLineId: user.lineId },
    ];
    // Coordination is a same-day operation; do not mix yesterday/tomorrow.
    where.startDate = today;
    where.endDate = today;
  }

  const rows = await prisma.transferRequest.findMany({
    where,
    include: transferInclude,
    orderBy: [{ createdAt: "desc" }],
    take: filters.take,
  });

  return rows.map(toDto);
}

export async function getTransfer(user: SessionUser, id: string): Promise<TransferRequestDTO> {
  await reconcileExpiredTransfers();
  const request = await prisma.transferRequest.findUnique({
    where: { id },
    include: transferInclude,
  });
  if (!request) throw new ServiceError(404, "Không tìm thấy yêu cầu điều phối.");

  const canView =
    isAdmin(user) ||
    user.lineId === request.requestingLineId ||
    user.lineId === request.providingLineId;
  if (!canView) {
    throw new ServiceError(403, "Bạn không thuộc hai line của yêu cầu này.");
  }
  if (!isAdmin(user) && request.startDate.getTime() !== todayDateOnly().getTime()) {
    throw new ServiceError(404, "Yêu cầu điều phối chỉ xem trong ngày.");
  }

  return toDto(request);
}

async function unavailableEmployeeIds(
  db: Prisma.TransactionClient | typeof prisma,
  employeeIds: string[],
  start: Date,
  end: Date,
  excludeRequestId?: string,
): Promise<Set<string>> {
  if (employeeIds.length === 0) return new Set();

  const conflicts = await db.transferItem.findMany({
    where: {
      employeeId: { in: employeeIds },
      status: { in: ["REQUESTED", "ACTIVE"] },
      request: {
        status: { in: ["PENDING", "APPROVED"] },
        startDate: { lte: end },
        endDate: { gte: start },
        ...(excludeRequestId ? { id: { not: excludeRequestId } } : {}),
      },
    },
    select: { employeeId: true },
  });

  return new Set(conflicts.map((conflict) => conflict.employeeId));
}

export async function getAvailableEmployees(
  user: SessionUser,
  lineId: string,
  startStr: string,
  endStr: string,
) {
  await reconcileExpiredTransfers();
  const start = parseDateOnly(startStr);
  const end = parseDateOnly(endStr);
  if (end.getTime() !== start.getTime()) {
    throw new ServiceError(400, "Chỉ được mượn nhân sự trong một ngày.");
  }

  const employees = await prisma.employee.findMany({
    where: { homeLineId: lineId, status: { in: ["ACTIVE", "NEW"] } },
    select: { id: true, employeeCode: true, fullName: true, status: true },
    orderBy: { employeeCode: "asc" },
  });

  const unavailable = await unavailableEmployeeIds(
    prisma,
    employees.map((employee) => employee.id),
    start,
    end,
  );

  return employees.map((employee) => ({
    ...employee,
    available: !unavailable.has(employee.id),
  }));
}

export async function createTransfer(
  user: SessionUser,
  input: {
    requestingLineId?: string;
    providingLineId: string;
    mode: "COUNT" | "SPECIFIC";
    requestedCount?: number;
    employeeIds: string[];
    startDate: string;
    endDate: string;
    reason: string;
    note?: string;
  },
): Promise<TransferRequestDTO> {
  const requestingLineId = input.requestingLineId ?? user.lineId;
  if (!requestingLineId) throw new ServiceError(400, "Chưa xác định line cần hỗ trợ.");
  assertCanAccessLine(user, requestingLineId);

  if (requestingLineId === input.providingLineId) {
    throw new ServiceError(400, "Line cung cấp phải khác line đang cần hỗ trợ.");
  }

  const [requestingLine, providingLine] = await Promise.all([
    prisma.productionLine.findUnique({ where: { id: requestingLineId } }),
    prisma.productionLine.findUnique({ where: { id: input.providingLineId } }),
  ]);
  if (!requestingLine || !providingLine) {
    throw new ServiceError(404, "Production line không tồn tại.");
  }

  await reconcileExpiredTransfers();
  const start = parseDateOnly(input.startDate);
  const end = parseDateOnly(input.endDate);
  if (end.getTime() !== start.getTime()) {
    throw new ServiceError(400, "Điều chuyển chỉ áp dụng trong một ngày; hết ca tự trả về line gốc.");
  }
  if (!isAdmin(user) && start.getTime() !== todayDateOnly().getTime()) {
    throw new ServiceError(400, "Chỉ được mượn nhân sự trong ngày hôm nay.");
  }

  let employeeIds = input.employeeIds;
  if (input.mode === "SPECIFIC") {
    const employees = await prisma.employee.findMany({
      where: { id: { in: employeeIds }, homeLineId: input.providingLineId, status: { in: ["ACTIVE", "NEW"] } },
      select: { id: true, fullName: true },
    });
    if (employees.length !== employeeIds.length) {
      throw new ServiceError(400, "Có nhân viên không còn làm ở line cung cấp.");
    }

    const unavailable = await unavailableEmployeeIds(prisma, employeeIds, start, end);
    if (unavailable.size > 0) {
      const names = employees
        .filter((employee) => unavailable.has(employee.id))
        .map((employee) => employee.fullName)
        .join(", ");
      throw new ServiceError(409, `Nhân viên đang được giữ cho một yêu cầu khác: ${names}.`);
    }
  } else {
    if (!input.requestedCount || input.requestedCount < 1) {
      throw new ServiceError(400, "Nhập số lượng nhân viên cần mượn.");
    }
    employeeIds = [];
  }

  const request = await prisma.$transaction(async (tx) => {
    const created = await tx.transferRequest.create({
      data: {
        requestingLineId,
        providingLineId: input.providingLineId,
        requestedById: user.id,
        status: "PENDING",
        reason: input.reason.trim(),
        startDate: start,
        endDate: end,
        requestedCount: input.mode === "SPECIFIC" ? employeeIds.length : input.requestedCount,
        note: input.note?.trim() || null,
        items:
          input.mode === "SPECIFIC"
            ? {
                create: employeeIds.map((employeeId) => ({
                  employeeId,
                  status: "REQUESTED" as const,
                })),
              }
            : undefined,
      },
      include: transferInclude,
    });

    await writeAudit(tx, {
      actorId: user.id,
      action: "TRANSFER_REQUESTED",
      entityType: "TRANSFER_REQUEST",
      entityId: created.id,
      lineId: requestingLineId,
      metadata: {
        providingLineId: input.providingLineId,
        startDate: input.startDate,
        endDate: input.endDate,
        requestedCount: created.requestedCount,
      },
    });

    return created;
  });

  await notifyLine(input.providingLineId, {
    title: "Yêu cầu mượn người mới",
    body: `${request.requestingLine.name} cần ${request.requestedCount ?? request.items.length} người cho hôm nay.`,
    url: "/manpower",
  }).catch((error) => console.error("[push] transfer requested", error));

  return toDto(request);
}

export async function decideTransfer(
  user: SessionUser,
  id: string,
  input: { action: "approve" | "reject" | "cancel" | "complete"; employeeIds?: string[]; note?: string },
): Promise<TransferRequestDTO> {
  const request = await prisma.transferRequest.findUnique({
    where: { id },
    include: transferInclude,
  });
  if (!request) throw new ServiceError(404, "Không tìm thấy yêu cầu điều phối.");
  if (!isAdmin(user) && request.startDate.getTime() !== todayDateOnly().getTime()) {
    throw new ServiceError(404, "Yêu cầu điều phối chỉ xử lý trong ngày.");
  }

  const isProvider = user.lineId === request.providingLineId;
  const isRequester = user.lineId === request.requestingLineId;
  const admin = isAdmin(user);

  if (input.action === "cancel") {
    if (!admin && !isRequester) {
      throw new ServiceError(403, "Chỉ line đang cần hỗ trợ mới được huỷ yêu cầu.");
    }
    if (request.status !== "PENDING" && request.status !== "APPROVED") {
      throw new ServiceError(409, "Chỉ huỷ được yêu cầu đang chờ duyệt hoặc đã duyệt.");
    }
  } else {
    if (!admin && !isProvider) {
      throw new ServiceError(403, "Chỉ Leader của line cung cấp mới được xử lý yêu cầu này.");
    }
  }

  if (input.action === "approve" && request.status !== "PENDING") {
    throw new ServiceError(409, "Yêu cầu này không còn ở trạng thái chờ duyệt.");
  }
  if (input.action === "reject" && request.status !== "PENDING") {
    throw new ServiceError(409, "Chỉ từ chối được yêu cầu đang chờ duyệt.");
  }
  if (input.action === "complete" && request.status !== "APPROVED") {
    throw new ServiceError(409, "Chỉ hoàn tất được yêu cầu đã duyệt.");
  }

  if (input.action === "reject" || input.action === "cancel") {
    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.transferRequest.update({
        where: { id: request.id },
        data: {
          status: input.action === "reject" ? "REJECTED" : "CANCELLED",
          decidedById: input.action === "reject" ? user.id : request.decidedById,
          decidedAt: input.action === "reject" ? new Date() : request.decidedAt,
          note: input.note?.trim() || request.note,
        },
        include: transferInclude,
      });

      await tx.transferItem.updateMany({
        where: { requestId: request.id, status: "REQUESTED" },
        data: { status: "CANCELLED" },
      });

      if (input.action === "cancel") {
        await tx.transferItem.updateMany({
          where: { requestId: request.id, status: "ACTIVE" },
          data: { status: "RETURNED", returnedAt: new Date() },
        });
      }

      await writeAudit(tx, {
        actorId: user.id,
        action: input.action === "reject" ? "TRANSFER_REJECTED" : "TRANSFER_CANCELLED",
        entityType: "TRANSFER_REQUEST",
        entityId: request.id,
        lineId: request.providingLineId,
        metadata: { note: input.note?.trim() || null },
      });

      return row;
    });

    return toDto(updated);
  }

  if (input.action === "complete") {
    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.transferRequest.update({
        where: { id: request.id },
        data: {
          status: "COMPLETED",
          completedAt: new Date(),
          note: input.note?.trim() || request.note,
        },
        include: transferInclude,
      });

      await tx.transferItem.updateMany({
        where: { requestId: request.id, status: "ACTIVE" },
        data: { status: "RETURNED", returnedAt: new Date() },
      });

      await writeAudit(tx, {
        actorId: user.id,
        action: "TRANSFER_COMPLETED",
        entityType: "TRANSFER_REQUEST",
        entityId: request.id,
        lineId: request.providingLineId,
        metadata: { note: input.note?.trim() || null },
      });

      return row;
    });

    return toDto(updated);
  }

  // approve
  const requestedEmployeeIds = request.items.map((item) => item.employeeId);
  let assignIds = requestedEmployeeIds;

  if (assignIds.length === 0) {
    assignIds = input.employeeIds ?? [];
    if (assignIds.length === 0) {
      throw new ServiceError(400, "Chọn nhân viên cụ thể để duyệt yêu cầu này.");
    }
    if (request.requestedCount && assignIds.length !== request.requestedCount) {
      throw new ServiceError(
        400,
        `Yêu cầu cần ${request.requestedCount} nhân viên, đang chọn ${assignIds.length}.`,
      );
    }
  }

  const employees = await prisma.employee.findMany({
    where: {
      id: { in: assignIds },
      homeLineId: request.providingLineId,
      status: { in: ["ACTIVE", "NEW"] },
    },
    select: { id: true, fullName: true },
  });
  if (employees.length !== assignIds.length) {
    throw new ServiceError(400, "Có nhân viên không còn làm ở line cung cấp.");
  }

  const unavailable = await unavailableEmployeeIds(
    prisma,
    assignIds,
    request.startDate,
    request.endDate,
    request.id,
  );
  if (unavailable.size > 0) {
    const names = employees
      .filter((employee) => unavailable.has(employee.id))
      .map((employee) => employee.fullName)
      .join(", ");
    throw new ServiceError(409, `Nhân viên đã được điều chuyển cho yêu cầu khác: ${names}.`);
  }

  try {
    const updated = await prisma.$transaction(
      async (tx) => {
        // Re-check inside the transaction to close the double-approval window.
        const conflicts = await tx.transferItem.findMany({
          where: {
            employeeId: { in: assignIds },
            status: { in: ["REQUESTED", "ACTIVE"] },
            requestId: { not: request.id },
            request: {
              status: { in: ["PENDING", "APPROVED"] },
              startDate: { lte: request.endDate },
              endDate: { gte: request.startDate },
            },
          },
          select: { employeeId: true },
        });
        if (conflicts.length > 0) {
          throw new ServiceError(409, "Một nhân viên vừa được điều chuyển ở một yêu cầu khác. Tải lại và thử lại.");
        }

        const row = await tx.transferRequest.update({
          where: { id: request.id },
          data: { status: "APPROVED", decidedById: user.id, decidedAt: new Date() },
          include: transferInclude,
        });

        if (request.items.length > 0) {
          await tx.transferItem.updateMany({
            where: { requestId: request.id, status: "REQUESTED" },
            data: { status: "ACTIVE", assignedAt: new Date() },
          });
        } else {
          await tx.transferItem.createMany({
            data: assignIds.map((employeeId) => ({
              requestId: request.id,
              employeeId,
              status: "ACTIVE" as const,
              assignedAt: new Date(),
            })),
          });
        }

        await writeAudit(tx, {
          actorId: user.id,
          action: "TRANSFER_APPROVED",
          entityType: "TRANSFER_REQUEST",
          entityId: request.id,
          lineId: request.providingLineId,
          metadata: {
            employeeIds: assignIds,
            startDate: request.startDate.toISOString().slice(0, 10),
            endDate: request.endDate.toISOString().slice(0, 10),
          },
        });

        return row;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    return toDto(updated);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ServiceError(409, "Một nhân viên vừa được điều chuyển ở một yêu cầu khác. Tải lại và thử lại.");
    }
    throw error;
  }
}
