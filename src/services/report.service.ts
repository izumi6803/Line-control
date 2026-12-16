import { prisma } from "@/lib/prisma";
import { parseDateOnly } from "@/lib/date";
import { ServiceError } from "@/lib/errors";
import { isAdmin } from "@/lib/permissions";
import type { SessionUser } from "@/lib/auth";
import { listOvertime } from "./overtime.service";
import type { AttendanceReportRow, OtReportRow, OtSummaryRow } from "@/types";

export type AttendanceReportFilters = {
  from: string;
  to: string;
  lineId?: string;
  includeDrafts?: boolean;
};

function scopedLineId(user: SessionUser, requested?: string): string | undefined {
  if (isAdmin(user)) return requested;
  if (!user.lineId) return "__none__";
  if (requested && requested !== user.lineId) {
    throw new ServiceError(403, "Bạn chỉ được xuất báo cáo cho line mình phụ trách.");
  }
  return user.lineId;
}

export async function getAttendanceReportRows(
  user: SessionUser,
  filters: AttendanceReportFilters,
): Promise<AttendanceReportRow[]> {
  const from = parseDateOnly(filters.from);
  const to = parseDateOnly(filters.to);
  if (to < from) throw new ServiceError(400, "Khoảng ngày chưa hợp lệ.");

  const lineId = scopedLineId(user, filters.lineId);

  const sessions = await prisma.attendanceSession.findMany({
    where: {
      workDate: { gte: from, lte: to },
      ...(lineId ? { lineId } : {}),
      ...(filters.includeDrafts ? {} : { status: "COMPLETED" }),
    },
    include: {
      line: { include: { leader: { select: { fullName: true } } } },
      completedBy: { select: { fullName: true } },
      records: {
        include: { employee: { include: { homeLine: { select: { code: true } } } } },
        orderBy: { employee: { employeeCode: "asc" } },
      },
    },
    orderBy: [{ workDate: "asc" }, { line: { code: "asc" } }],
  });

  const rows: AttendanceReportRow[] = [];
  for (const session of sessions) {
    for (const record of session.records) {
      rows.push({
        workDate: session.workDate,
        lineCode: session.line.code,
        lineName: session.line.name,
        employeeCode: record.employee.employeeCode,
        fullName: record.employee.fullName,
        homeLineCode: record.employee.homeLine.code,
        workingLineCode: session.line.code,
        status: record.status,
        sessionStatus: session.status,
        leaderName: session.completedBy?.fullName ?? session.line.leader?.fullName ?? "—",
        submittedAt: session.completedAt,
        note: record.note,
      });
    }
  }

  return rows;
}

export async function getOtReportRows(
  user: SessionUser,
  filters: { from: string; to: string; lineId?: string },
): Promise<OtReportRow[]> {
  const lineId = scopedLineId(user, filters.lineId);
  const records = await listOvertime(user, {
    from: filters.from,
    to: filters.to,
    lineId,
  });

  return records.map((record) => ({
    otDate: record.otDate,
    employeeCode: record.employeeCode,
    fullName: record.fullName,
    lineCode: "",
    lineName: record.actualLineName,
    startMinute: record.startMinute,
    endMinute: record.endMinute,
    totalMinutes: record.totalMinutes,
    note: record.note,
    createdByName: record.createdByName,
  }));
}

export async function getOtSummaryRows(
  user: SessionUser,
  filters: { from: string; to: string; lineId?: string },
): Promise<OtSummaryRow[]> {
  const lineId = scopedLineId(user, filters.lineId);
  const { getOtSummary } = await import("./overtime.service");
  return getOtSummary(user, { from: filters.from, to: filters.to, lineId });
}
