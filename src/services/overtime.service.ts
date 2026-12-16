import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseDateOnly, timeToMinutes } from "@/lib/date";
import { ServiceError } from "@/lib/errors";
import { assertCanAccessLine, isAdmin } from "@/lib/permissions";
import type { SessionUser } from "@/lib/auth";
import type { OtRecordDTO, OtSummaryRow } from "@/types";
import { writeAudit } from "./audit";

const otInclude = {
  employee: true,
  actualLine: true,
  createdBy: { select: { fullName: true } },
} satisfies Prisma.OtRecordInclude;

type OtWithRelations = Prisma.OtRecordGetPayload<{ include: typeof otInclude }>;

function toDto(record: OtWithRelations): OtRecordDTO {
  return {
    id: record.id,
    employeeId: record.employeeId,
    employeeCode: record.employee.employeeCode,
    fullName: record.employee.fullName,
    actualLineId: record.actualLineId,
    actualLineName: record.actualLine.name,
    otDate: record.otDate,
    startMinute: record.startMinute,
    endMinute: record.endMinute,
    totalMinutes: record.totalMinutes,
    note: record.note,
    source: record.source,
    createdByName: record.createdBy.fullName,
  };
}

export type OtFilters = {
  from: string;
  to: string;
  lineId?: string;
  q?: string;
};

export async function listOvertime(user: SessionUser, filters: OtFilters): Promise<OtRecordDTO[]> {
  const from = parseDateOnly(filters.from);
  const to = parseDateOnly(filters.to);
  if (to < from) throw new ServiceError(400, "Khoảng ngày chưa hợp lệ.");

  const where: Prisma.OtRecordWhereInput = {
    otDate: { gte: from, lte: to },
  };

  if (isAdmin(user)) {
    if (filters.lineId) where.actualLineId = filters.lineId;
  } else {
    if (!user.lineId) return [];
    if (filters.lineId && filters.lineId !== user.lineId) return [];
    // OT belongs to the line where the work happened, including borrowed employees.
    where.actualLineId = user.lineId;
  }

  const q = filters.q?.trim();
  if (q) {
    where.AND = [
      {
        OR: [
          { employee: { employeeCode: { contains: q, mode: "insensitive" } } },
          { employee: { fullName: { contains: q, mode: "insensitive" } } },
        ],
      },
    ];
  }

  const rows = await prisma.otRecord.findMany({
    where,
    include: otInclude,
    orderBy: [{ otDate: "desc" }, { employee: { employeeCode: "asc" } }],
  });

  return rows.map(toDto);
}

export async function getOtSummary(user: SessionUser, filters: OtFilters): Promise<OtSummaryRow[]> {
  const rows = await listOvertime(user, filters);
  const map = new Map<
    string,
    { row: Omit<OtSummaryRow, "days">; dates: Set<string> }
  >();

  for (const row of rows) {
    const key = `${row.employeeId}:${row.actualLineId}`;
    const current =
      map.get(key) ??
      {
        row: {
          employeeId: row.employeeId,
          employeeCode: row.employeeCode,
          fullName: row.fullName,
          lineName: row.actualLineName,
          totalMinutes: 0,
          records: 0,
        },
        dates: new Set<string>(),
      };

    current.row.records += 1;
    current.row.totalMinutes += row.totalMinutes;
    current.dates.add(row.otDate.toISOString().slice(0, 10));
    map.set(key, current);
  }

  return [...map.values()]
    .map(({ row, dates }) => ({ ...row, days: dates.size }))
    .sort((a, b) => b.totalMinutes - a.totalMinutes);
}

export async function saveOvertime(
  user: SessionUser,
  input: {
    id?: string;
    employeeId: string;
    otDate: string;
    actualLineId: string;
    startTime: string;
    endTime: string;
    note?: string;
  },
): Promise<OtRecordDTO> {
  const startMinute = timeToMinutes(input.startTime);
  const endMinute = timeToMinutes(input.endTime);
  if (startMinute === null || endMinute === null) {
    throw new ServiceError(400, "Giờ bắt đầu hoặc kết thúc không hợp lệ.");
  }
  if (endMinute <= startMinute) {
    throw new ServiceError(400, "Giờ kết thúc phải sau giờ bắt đầu.");
  }

  const date = parseDateOnly(input.otDate);
  assertCanAccessLine(user, input.actualLineId);

  const employee = await prisma.employee.findUnique({ where: { id: input.employeeId } });
  if (!employee) throw new ServiceError(404, "Không tìm thấy nhân viên.");
  if (employee.status === "INACTIVE") {
    throw new ServiceError(400, "Nhân viên đã nghỉ việc, không thể ghi nhận OT.");
  }

  const loanItem = await prisma.transferItem.findFirst({
    where: {
      employeeId: employee.id,
      status: "ACTIVE",
      request: {
        requestingLineId: input.actualLineId,
        status: "APPROVED",
        startDate: { lte: date },
        endDate: { gte: date },
      },
    },
  });

  if (employee.homeLineId !== input.actualLineId && !loanItem) {
    throw new ServiceError(
      400,
      "Nhân viên không làm việc tại line này trong ngày đã chọn. Kiểm tra lại line thực tế hoặc ngày.",
    );
  }

  if (input.id) {
    const existing = await prisma.otRecord.findUnique({ where: { id: input.id } });
    if (!existing) throw new ServiceError(404, "Không tìm thấy bản ghi OT.");
    assertCanAccessLine(user, existing.actualLineId);

    const overlap = await prisma.otRecord.findFirst({
      where: {
        id: { not: existing.id },
        employeeId: employee.id,
        otDate: date,
        startMinute: { lt: endMinute },
        endMinute: { gt: startMinute },
      },
    });
    if (overlap) throw new ServiceError(409, "Khoảng giờ OT này trùng với một bản ghi khác của nhân viên.");

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.otRecord.update({
        where: { id: existing.id },
        data: {
          employeeId: employee.id,
          otDate: date,
          actualLineId: input.actualLineId,
          startMinute,
          endMinute,
          totalMinutes: endMinute - startMinute,
          note: input.note?.trim() || null,
          source: existing.source === "LINE_PLAN" ? "MANUAL" : existing.source,
        },
        include: otInclude,
      });

      await writeAudit(tx, {
        actorId: user.id,
        action: "OT_UPDATED",
        entityType: "OT_RECORD",
        entityId: row.id,
        lineId: input.actualLineId,
        metadata: {
          before: {
            startMinute: existing.startMinute,
            endMinute: existing.endMinute,
            totalMinutes: existing.totalMinutes,
          },
          after: { startMinute, endMinute, totalMinutes: endMinute - startMinute },
        },
      });

      return row;
    });

    return toDto(updated);
  }

  const overlap = await prisma.otRecord.findFirst({
    where: {
      employeeId: employee.id,
      otDate: date,
      startMinute: { lt: endMinute },
      endMinute: { gt: startMinute },
    },
  });
  if (overlap) throw new ServiceError(409, "Khoảng giờ OT này trùng với một bản ghi khác của nhân viên.");

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.otRecord.create({
      data: {
        employeeId: employee.id,
        otDate: date,
        actualLineId: input.actualLineId,
        startMinute,
        endMinute,
        totalMinutes: endMinute - startMinute,
        note: input.note?.trim() || null,
        source: "MANUAL",
        createdById: user.id,
      },
      include: otInclude,
    });

    await writeAudit(tx, {
      actorId: user.id,
      action: "OT_CREATED",
      entityType: "OT_RECORD",
      entityId: row.id,
      lineId: input.actualLineId,
      metadata: { employeeId: employee.id, totalMinutes: row.totalMinutes, otDate: input.otDate },
    });

    return row;
  });

  return toDto(created);
}
