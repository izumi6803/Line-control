import { prisma } from "@/lib/prisma";
import { parseDateOnly } from "@/lib/date";
import type { SessionUser } from "@/lib/auth";
import { isAdmin } from "@/lib/permissions";
import type { WorkforceOverview, WorkforceLine } from "@/types";
import { reconcileExpiredPoolEntries } from "./pool.service";
import { reconcileExpiredTransfers } from "./transfer.service";

export async function getWorkforceOverview(user: SessionUser, dateStr: string): Promise<WorkforceOverview> {
  await reconcileExpiredPoolEntries();
  await reconcileExpiredTransfers();
  const date = parseDateOnly(dateStr);

  const [lines, sessions, planSessions, activeItems, pendingRequests, recentRows, poolRows] = await Promise.all([
    prisma.productionLine.findMany({
      where: { isActive: true },
      include: {
        leader: { select: { fullName: true } },
        _count: { select: { employees: { where: { status: { in: ["ACTIVE", "NEW"] } } } } },
      },
      orderBy: { code: "asc" },
    }),
    prisma.attendanceSession.findMany({
      where: { workDate: date, status: "COMPLETED" },
      include: {
        line: { select: { id: true, code: true, name: true } },
        completedBy: { select: { fullName: true } },
        records: { select: { status: true } },
      },
    }),
    // Draft sessions also carry the plan target, so a Leader's edit shows up before completion.
    prisma.attendanceSession.findMany({
      where: { workDate: date },
      select: { lineId: true, requiredHeadcount: true },
    }),
    prisma.transferItem.findMany({
      where: {
        status: "ACTIVE",
        request: { status: "APPROVED", startDate: { lte: date }, endDate: { gte: date } },
      },
      select: {
        employeeId: true,
        request: { select: { requestingLineId: true, providingLineId: true } },
      },
    }),
    prisma.transferRequest.findMany({
      where: {
        status: "PENDING",
        ...(isAdmin(user)
          ? {}
          : {
              OR: [
                { requestingLineId: user.lineId ?? undefined },
                { providingLineId: user.lineId ?? undefined },
              ],
              startDate: date,
              endDate: date,
            }),
      },
      select: { id: true },
    }),
    prisma.attendanceSession.findMany({
      where: { status: "COMPLETED", completedAt: { not: null } },
      include: {
        line: { select: { name: true } },
        completedBy: { select: { fullName: true } },
        records: { select: { status: true } },
      },
      orderBy: { completedAt: "desc" },
      take: 5,
    }),
    prisma.manpowerPoolEntry.findMany({
      where: { workDate: date, employee: { status: { not: "INACTIVE" } } },
      select: { sourceLineId: true, targetLineId: true, employeeId: true },
    }),
  ]);

  const sessionByLine = new Map(sessions.map((session) => [session.lineId, session]));
  const planByLine = new Map(planSessions.map((session) => [session.lineId, session]));
  const poolOutByLine = new Map<string, number>();
  const poolInByLine = new Map<string, number>();
  for (const entry of poolRows) {
    poolOutByLine.set(entry.sourceLineId, (poolOutByLine.get(entry.sourceLineId) ?? 0) + 1);
    if (entry.targetLineId) {
      poolInByLine.set(entry.targetLineId, (poolInByLine.get(entry.targetLineId) ?? 0) + 1);
    }
  }
  const loanOutByLine = new Map<string, Set<string>>();
  const loanInByLine = new Map<string, Set<string>>();
  const addLoan = (
    target: Map<string, Set<string>>,
    lineId: string,
    employeeId: string,
  ) => {
    const current = target.get(lineId);
    if (current) current.add(employeeId);
    else target.set(lineId, new Set([employeeId]));
  };
  for (const item of activeItems) {
    addLoan(loanOutByLine, item.request.providingLineId, item.employeeId);
    addLoan(loanInByLine, item.request.requestingLineId, item.employeeId);
  }
  // Support-pool entries are temporary same-day moves as well:
  // out of the source line, and into the assigned line once distributed.
  for (const entry of poolRows) {
    addLoan(loanOutByLine, entry.sourceLineId, entry.employeeId);
    if (entry.targetLineId) addLoan(loanInByLine, entry.targetLineId, entry.employeeId);
  }

  const workforceLines: WorkforceLine[] = lines.map((line) => {
    const session = sessionByLine.get(line.id);
    const requiredHeadcount = planByLine.get(line.id)?.requiredHeadcount ?? line.requiredHeadcount;
    const basePresent = session?.records.filter((record) => record.status === "PRESENT").length ?? 0;
    const present = Math.max(
      0,
      basePresent - (poolOutByLine.get(line.id) ?? 0) + (poolInByLine.get(line.id) ?? 0),
    );
    const absent = session?.records.filter((record) => record.status === "ABSENT").length ?? 0;
    const leave = session?.records.filter((record) => record.status === "LEAVE").length ?? 0;

    let status: WorkforceLine["status"] = "NO_DATA";
    if (session) {
      if (present < requiredHeadcount) status = "SHORTAGE";
      else if (present === requiredHeadcount) status = "SUFFICIENT";
      else status = "POTENTIAL_SURPLUS";
    }

    return {
      id: line.id,
      code: line.code,
      name: line.name,
      requiredHeadcount,
      leaderName: line.leader?.fullName ?? null,
      headcount: line._count.employees,
      present,
      absent,
      leave,
      loanOut: loanOutByLine.get(line.id)?.size ?? 0,
      loanIn: loanInByLine.get(line.id)?.size ?? 0,
      status,
      sessionStatus: session?.status ?? null,
    };
  });

  const recentSessions = recentRows.map((session) => ({
      id: session.id,
      lineName: session.line.name,
      completedAt: session.completedAt,
      completedByName: session.completedBy?.fullName ?? null,
      present: session.records.filter((record) => record.status === "PRESENT").length,
      total: session.records.length,
    }));

  return {
    date,
    totals: {
      employees: workforceLines.reduce((sum, line) => sum + line.headcount, 0),
      required: workforceLines.reduce((sum, line) => sum + line.requiredHeadcount, 0),
      present: workforceLines.reduce((sum, line) => sum + line.present, 0),
      absent: workforceLines.reduce((sum, line) => sum + line.absent, 0),
      leave: workforceLines.reduce((sum, line) => sum + line.leave, 0),
      loanOut: workforceLines.reduce((sum, line) => sum + line.loanOut, 0),
      loanIn: workforceLines.reduce((sum, line) => sum + line.loanIn, 0),
      pendingRequests: pendingRequests.length,
    },
    lines: workforceLines,
    attention: workforceLines
      .filter((line) => line.status === "SHORTAGE")
      .sort((a, b) => a.present - a.requiredHeadcount - (b.present - b.requiredHeadcount)),
    recentSessions,
    pendingRequests: pendingRequests.length,
  };
}
