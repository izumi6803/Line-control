import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { addDays, dateOnlyString, parseDateOnly } from "@/lib/date";
import { getOtReleaseState } from "@/lib/ot-window";
import { SHIFTS, type ShiftMode } from "@/lib/shift";
import { ServiceError } from "@/lib/errors";
import type { SessionUser } from "@/lib/auth";
import type {
  ManpowerPoolOverview,
  PoolCandidateDTO,
  PoolCoordinatorDTO,
  PoolDateState,
  PoolEmployeeDTO,
  PoolLeaderDTO,
  PoolLineDTO,
  PoolSkillCount,
  PoolStatus,
} from "@/types";
import { writeAudit } from "./audit";
import { getShiftMode } from "./shift.service";

const poolSessionInclude = {
  line: true,
  records: {
    include: {
      employee: {
        include: { skill: { select: { id: true, name: true } } },
      },
    },
  },
} satisfies Prisma.AttendanceSessionInclude;

const entryInclude = {
  employee: {
    include: { skill: { select: { id: true, name: true } } },
  },
  sourceLine: true,
  targetLine: true,
  pooledBy: { select: { fullName: true } },
  assignedBy: { select: { fullName: true } },
} satisfies Prisma.ManpowerPoolEntryInclude;

const leaderInclude = {
  line: { select: { id: true, code: true, name: true } },
} satisfies Prisma.UserInclude;

type PoolSession = Prisma.AttendanceSessionGetPayload<{ include: typeof poolSessionInclude }>;
type PoolEntry = Prisma.ManpowerPoolEntryGetPayload<{ include: typeof entryInclude }>;
type PoolLeader = Prisma.UserGetPayload<{ include: typeof leaderInclude }>;

export type PoolClockState = {
  mode: ShiftMode;
  workDate: Date;
  workDateString: string;
  ended: boolean;
};

/**
 * The support pool follows the active shift, not the calendar:
 * - Day shift on date D ends at 14:00 on D.
 * - Night shift for date D runs 22:00 on D until 06:00 on D+1.
 * After the shift ends, pooled workers return to their home line.
 */
export async function getPoolClockState(now = new Date()): Promise<PoolClockState> {
  const mode = await getShiftMode();
  const release = getOtReleaseState(now, mode);

  let workDate = release.today;
  let ended = false;
  if (mode === "NIGHT" && release.minutes < SHIFTS.NIGHT.endMinute) {
    workDate = addDays(release.today, -1);
  } else if (mode === "DAY" && release.minutes >= SHIFTS.DAY.endMinute) {
    ended = true;
  }

  return { mode, workDate, workDateString: dateOnlyString(workDate), ended };
}

async function assertPoolDateOpen(date: Date): Promise<void> {
  const clock = await getPoolClockState();
  if (clock.ended && date.getTime() === clock.workDate.getTime()) {
    throw new ServiceError(
      409,
      "Đã hết ca làm hiện tại — nhân lực đã trở về line gốc, không thể điều phối thêm.",
    );
  }
  if (date.getTime() !== clock.workDate.getTime()) {
    throw new ServiceError(
      409,
      "Chỉ điều phối nhân lực trong ca làm việc hiện tại. Hết ca, nhân lực đã trở về line gốc.",
    );
  }
}

/**
 * Lazy shift-end reconciliation: removes support-pool entries once their shift
 * has ended so dashboard and pool views show staff back at their home lines.
 */
export async function reconcileExpiredPoolEntries(
  now = new Date(),
  clock?: PoolClockState,
): Promise<number> {
  const state = clock ?? (await getPoolClockState(now));
  const expiredDateFilters: Prisma.ManpowerPoolEntryWhereInput[] = [
    { workDate: { lt: state.workDate } },
  ];
  if (state.mode === "DAY" && state.ended) {
    expiredDateFilters.push({ workDate: state.workDate });
  }

  const entries = await prisma.manpowerPoolEntry.findMany({
    where: { OR: expiredDateFilters },
    select: {
      id: true,
      workDate: true,
      employeeId: true,
      sourceLineId: true,
      targetLineId: true,
      status: true,
    },
  });
  if (entries.length === 0) return 0;

  await prisma.$transaction(async (tx) => {
    await tx.manpowerPoolEntry.deleteMany({
      where: { id: { in: entries.map((entry) => entry.id) } },
    });
    for (const entry of entries) {
      await writeAudit(tx, {
        actorId: null,
        action: "POOL_AUTO_RETURNED",
        entityType: "MANPOWER_POOL",
        entityId: entry.id,
        lineId: entry.sourceLineId,
        metadata: {
          workDate: dateOnlyString(entry.workDate),
          reason: "Hết ca làm, tự trả về line gốc.",
          reasonType: "SHIFT_END",
          employeeId: entry.employeeId,
          sourceLineId: entry.sourceLineId,
          previousStatus: entry.status,
          previousTargetLineId: entry.targetLineId,
          shiftMode: state.mode,
        },
      });
    }
  });

  return entries.length;
}

function skillCounts(session: PoolSession | undefined): PoolSkillCount[] {
  if (!session) return [];
  const map = new Map<string, PoolSkillCount>();
  for (const record of session.records) {
    if (record.status !== "PRESENT" || record.employee.status === "INACTIVE") continue;
    const skill = record.employee.skill;
    const key = skill?.id ?? "none";
    const current = map.get(key);
    if (current) current.count += 1;
    else map.set(key, { skillId: skill?.id ?? null, name: skill?.name ?? "Chưa có skill", count: 1 });
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function toCoordinator(leader: PoolLeader): PoolCoordinatorDTO {
  return {
    id: leader.id,
    fullName: leader.fullName,
    lineId: leader.line?.id ?? null,
    lineCode: leader.line?.code ?? null,
    lineName: leader.line?.name ?? null,
  };
}

function toEntry(entry: PoolEntry): PoolEmployeeDTO {
  return {
    id: entry.id,
    employeeId: entry.employeeId,
    employeeCode: entry.employee.employeeCode,
    fullName: entry.employee.fullName,
    skillId: entry.employee.skill?.id ?? null,
    skillName: entry.employee.skill?.name ?? null,
    sourceLineId: entry.sourceLineId,
    sourceLineCode: entry.sourceLine.code,
    sourceLineName: entry.sourceLine.name,
    targetLineId: entry.targetLineId,
    targetLineCode: entry.targetLine?.code ?? null,
    targetLineName: entry.targetLine?.name ?? null,
    status: entry.status,
    pooledById: entry.pooledById,
    pooledByName: entry.pooledBy?.fullName ?? null,
    assignedById: entry.assignedById,
    assignedByName: entry.assignedBy?.fullName ?? null,
    pooledAt: entry.createdAt,
    assignedAt: entry.assignedAt,
  };
}

async function loadPool(date: Date) {
  const [lines, sessions, entries, leaders] = await Promise.all([
    prisma.productionLine.findMany({
      where: { isActive: true },
      include: { leader: { select: { fullName: true } } },
      orderBy: { code: "asc" },
    }),
    prisma.attendanceSession.findMany({
      where: { workDate: date },
      include: poolSessionInclude,
    }),
    prisma.manpowerPoolEntry.findMany({
      where: { workDate: date, employee: { status: { not: "INACTIVE" } } },
      include: entryInclude,
      orderBy: { createdAt: "asc" },
    }),
    prisma.user.findMany({
      where: { role: "LEADER", isActive: true },
      include: leaderInclude,
      orderBy: { fullName: "asc" },
    }),
  ]);
  return { lines, sessions, entries, leaders };
}

export async function getPoolOverview(
  user: SessionUser,
  dateStr: string,
): Promise<ManpowerPoolOverview> {
  const now = new Date();
  const clock = await getPoolClockState(now);
  await reconcileExpiredPoolEntries(now, clock);
  const date = parseDateOnly(dateStr);
  const dateIsCurrent = date.getTime() === clock.workDate.getTime();
  const isOpen = dateIsCurrent && !clock.ended;
  const dateState: PoolDateState = isOpen
    ? "OPEN"
    : dateIsCurrent
      ? "ENDED"
      : date.getTime() > clock.workDate.getTime()
        ? "FUTURE"
        : "PAST";
  const isToday = dateIsCurrent;
  const { lines, sessions, entries, leaders } = await loadPool(date);

  const sessionByLine = new Map(sessions.map((session) => [session.lineId, session]));
  const poolOutByLine = new Map<string, number>();
  const poolInByLine = new Map<string, number>();
  const pooledEmployeeIds = new Set(entries.map((entry) => entry.employeeId));

  for (const entry of entries) {
    poolOutByLine.set(entry.sourceLineId, (poolOutByLine.get(entry.sourceLineId) ?? 0) + 1);
    if (entry.targetLineId) {
      poolInByLine.set(entry.targetLineId, (poolInByLine.get(entry.targetLineId) ?? 0) + 1);
    }
  }

  const lineDtos: PoolLineDTO[] = lines.map((line) => {
    const session = sessionByLine.get(line.id);
    const requiredHeadcount = session?.requiredHeadcount ?? line.requiredHeadcount;
    const present =
      session?.records.filter(
        (record) => record.status === "PRESENT" && record.employee.status !== "INACTIVE",
      ).length ?? 0;
    const poolOut = poolOutByLine.get(line.id) ?? 0;
    const poolIn = poolInByLine.get(line.id) ?? 0;
    const effectivePresent = Math.max(0, present - poolOut + poolIn);
    // Attendance drafts are live data too: the pool follows every saved change,
    // completion, reopen or headcount edit instead of freezing at completion time.
    const surplus = session ? Math.max(0, present - requiredHeadcount) : 0;
    const shortage = session ? Math.max(0, requiredHeadcount - effectivePresent) : 0;

    return {
      id: line.id,
      code: line.code,
      name: line.name,
      leaderName: line.leader?.fullName ?? null,
      requiredHeadcount,
      present,
      effectivePresent,
      surplus,
      shortage,
      poolOut,
      poolIn,
      pushed: poolOut,
      remainingToPush: Math.max(0, surplus - poolOut),
      sessionStatus: session?.status ?? null,
      skills: skillCounts(session),
    };
  });

  const surplusLines = lineDtos.filter((line) => line.surplus > 0);
  const collecting = surplusLines.some((line) => line.remainingToPush > 0);
  const availableCount = entries.filter((entry) => entry.status === "POOLED").length;

  let status: PoolStatus;
  if (surplusLines.length === 0) status = "NO_SURPLUS";
  else if (collecting) status = "COLLECTING";
  else if (availableCount > 0) status = "READY";
  else status = "DONE";

  const ready = status === "READY";
  const isCoordinator = user.role === "LEADER" && user.isPoolCoordinator;
  const coordinatorLeader = leaders.find((leader) => leader.isPoolCoordinator) ?? null;

  const myLine = user.lineId ? lineDtos.find((line) => line.id === user.lineId) ?? null : null;
  let candidates: PoolCandidateDTO[] = [];
  if (user.role === "LEADER" && user.lineId) {
    const session = sessionByLine.get(user.lineId);
    if (session) {
      candidates = session.records
        .filter(
          (record) =>
            record.status === "PRESENT" &&
            record.employee.status !== "INACTIVE" &&
            !pooledEmployeeIds.has(record.employeeId),
        )
        .map((record) => ({
          employeeId: record.employee.id,
          employeeCode: record.employee.employeeCode,
          fullName: record.employee.fullName,
          skillId: record.employee.skill?.id ?? null,
          skillName: record.employee.skill?.name ?? null,
        }));
    }
  }

  const leaderDtos: PoolLeaderDTO[] = leaders.map((leader) => ({
    id: leader.id,
    fullName: leader.fullName,
    lineId: leader.line?.id ?? null,
    lineCode: leader.line?.code ?? null,
    lineName: leader.line?.name ?? null,
    isPoolCoordinator: leader.isPoolCoordinator,
  }));

  return {
    date,
    isToday,
    isOpen,
    dateState,
    status,
    ready,
    isCoordinator,
    canAllocate: isCoordinator && isOpen,
    coordinator: coordinatorLeader ? toCoordinator(coordinatorLeader) : null,
    lines: lineDtos,
    myLine,
    candidates,
    pool: entries.map(toEntry),
    leaders: leaderDtos,
    totalSurplus: lineDtos.reduce((sum, line) => sum + line.surplus, 0),
    totalPushed: entries.length,
    totalShortage: lineDtos.reduce((sum, line) => sum + line.shortage, 0),
    availableCount,
  };
}

export async function pushToPool(
  user: SessionUser,
  input: { date: string; employeeIds: string[] },
): Promise<{ pushed: number }> {
  if (user.role !== "LEADER" || !user.lineId) {
    throw new ServiceError(403, "Chỉ Leader của line mới có thể đưa nhân lực lên danh sách hỗ trợ.");
  }
  const date = parseDateOnly(input.date);
  await assertPoolDateOpen(date);
  const lineId = user.lineId;

  const session = await prisma.attendanceSession.findUnique({
    where: { lineId_workDate: { lineId, workDate: date } },
    include: poolSessionInclude,
  });
  if (!session) {
    throw new ServiceError(
      400,
      "Line chưa có phiên điểm danh. Mở Điểm danh trước khi đưa nhân lực vào danh sách hỗ trợ.",
    );
  }

  const required = session.requiredHeadcount ?? session.line.requiredHeadcount;
  const presentRecords = session.records.filter(
    (record) => record.status === "PRESENT" && record.employee.status !== "INACTIVE",
  );
  const presentEmployeeIds = new Set(presentRecords.map((record) => record.employeeId));
  const sourceEntries = await prisma.manpowerPoolEntry.findMany({
    where: { workDate: date, sourceLineId: lineId },
    select: { employeeId: true },
  });
  const surplus = Math.max(0, presentRecords.length - required);
  const remaining = Math.max(0, surplus - sourceEntries.length);
  const uniqueIds = [...new Set(input.employeeIds)];

  if (uniqueIds.length === 0) {
    throw new ServiceError(400, "Chọn ít nhất một nhân viên để đưa lên danh sách hỗ trợ.");
  }
  if (surplus <= 0) {
    throw new ServiceError(400, "Line này không có nhân lực dư để đưa lên danh sách hỗ trợ.");
  }
  if (uniqueIds.length > remaining) {
    throw new ServiceError(
      400,
      `Line chỉ còn ${remaining} người dư cần đưa lên danh sách hỗ trợ.`,
    );
  }
  if (uniqueIds.some((id) => !presentEmployeeIds.has(id))) {
    throw new ServiceError(400, "Chỉ chọn nhân viên Có mặt trong phiên điểm danh.");
  }

  const alreadyPooled = await prisma.manpowerPoolEntry.findMany({
    where: { workDate: date, employeeId: { in: uniqueIds } },
    select: { employeeId: true },
  });
  if (alreadyPooled.length > 0) {
    throw new ServiceError(409, "Có nhân viên đã được đưa lên danh sách hỗ trợ trong ca.");
  }

  const employees = new Map(
    presentRecords
      .filter((record) => uniqueIds.includes(record.employeeId))
      .map((record) => [record.employeeId, record.employee]),
  );

  await prisma.$transaction(async (tx) => {
    for (const employeeId of uniqueIds) {
      const employee = employees.get(employeeId);
      if (!employee) throw new ServiceError(400, "Nhân viên không thuộc danh sách Có mặt.");
      const entry = await tx.manpowerPoolEntry.create({
        data: {
          workDate: date,
          employeeId,
          sourceLineId: lineId,
          pooledById: user.id,
        },
      });
      await writeAudit(tx, {
        actorId: user.id,
        action: "POOL_PUSHED",
        entityType: "MANPOWER_POOL",
        entityId: entry.id,
        lineId,
        metadata: {
          workDate: input.date,
          employeeId,
          employeeCode: employee.employeeCode,
          fullName: employee.fullName,
          sourceLineId: lineId,
        },
      });
    }
  });

  return { pushed: uniqueIds.length };
}

export async function assignPoolEntry(
  user: SessionUser,
  input: { date: string; entryId: string; targetLineId: string },
): Promise<{ entryId: string; targetLineId: string }> {
  if (user.role !== "LEADER" || !user.isPoolCoordinator) {
    throw new ServiceError(403, "Chỉ Leader được Admin phân bổ mới có thể chia nhân lực.");
  }
  const date = parseDateOnly(input.date);
  await assertPoolDateOpen(date);
  const entry = await prisma.manpowerPoolEntry.findFirst({
    where: { id: input.entryId, workDate: date },
  });
  if (!entry) throw new ServiceError(404, "Không tìm thấy nhân lực trong danh sách hỗ trợ.");
  if (entry.status === "ASSIGNED" && entry.targetLineId === input.targetLineId) {
    return { entryId: entry.id, targetLineId: input.targetLineId };
  }

  const overview = await getPoolOverview(user, input.date);
  const target = overview.lines.find((line) => line.id === input.targetLineId);
  if (!target) throw new ServiceError(404, "Không tìm thấy line đích.");
  if (target.sessionStatus === null) {
    throw new ServiceError(400, "Line đích chưa có phiên điểm danh để phân bổ.");
  }
  if (target.shortage <= 0) {
    throw new ServiceError(409, `Line ${target.code} đã đủ định biên.`);
  }

  await prisma.$transaction(async (tx) => {
    const current = await tx.manpowerPoolEntry.findUnique({ where: { id: entry.id } });
    if (!current) {
      throw new ServiceError(404, "Không tìm thấy nhân lực trong danh sách hỗ trợ.");
    }
    const previousTargetLineId = current.targetLineId;
    const updated = await tx.manpowerPoolEntry.update({
      where: { id: entry.id },
      data: {
        status: "ASSIGNED",
        targetLineId: target.id,
        assignedById: user.id,
        assignedAt: new Date(),
      },
    });
    await writeAudit(tx, {
      actorId: user.id,
      action: previousTargetLineId ? "POOL_REASSIGNED" : "POOL_ASSIGNED",
      entityType: "MANPOWER_POOL",
      entityId: updated.id,
      lineId: target.id,
      metadata: {
        workDate: input.date,
        employeeId: current.employeeId,
        sourceLineId: current.sourceLineId,
        previousTargetLineId,
        targetLineId: target.id,
        targetLineCode: target.code,
      },
    });
  });

  return { entryId: entry.id, targetLineId: target.id };
}

export async function returnPoolEntry(
  user: SessionUser,
  input: { date: string; entryId: string },
): Promise<{ entryId: string; sourceLineId: string }> {
  const date = parseDateOnly(input.date);
  await assertPoolDateOpen(date);
  const entry = await prisma.manpowerPoolEntry.findFirst({
    where: { id: input.entryId, workDate: date },
  });
  if (!entry) throw new ServiceError(404, "Không tìm thấy nhân lực trong danh sách hỗ trợ.");

  const allowed =
    user.role === "ADMIN" ||
    (user.role === "LEADER" &&
      (user.isPoolCoordinator || user.lineId === entry.sourceLineId));
  if (!allowed) {
    throw new ServiceError(
      403,
      "Chỉ Admin, Leader phân bổ hoặc Leader line gốc mới được trả nhân lực về line gốc.",
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.manpowerPoolEntry.delete({ where: { id: entry.id } });
    await writeAudit(tx, {
      actorId: user.id,
      action: "POOL_RETURNED",
      entityType: "MANPOWER_POOL",
      entityId: entry.id,
      lineId: entry.sourceLineId,
      metadata: {
        workDate: input.date,
        employeeId: entry.employeeId,
        sourceLineId: entry.sourceLineId,
        previousStatus: entry.status,
        previousTargetLineId: entry.targetLineId,
      },
    });
  });

  return { entryId: entry.id, sourceLineId: entry.sourceLineId };
}

/**
 * Rebuild the pool for a source line from the current attendance session.
 * Keeps only PRESENT, still-active employees and no more entries than the
 * current surplus; extra entries are returned to the source line automatically.
 */
export async function reconcilePoolForLine(
  lineId: string,
  workDate: Date,
  actorId: string,
  reason: string,
): Promise<{ removed: number }> {
  const existingCount = await prisma.manpowerPoolEntry.count({
    where: { sourceLineId: lineId, workDate },
  });
  if (existingCount === 0) return { removed: 0 };

  const session = await prisma.attendanceSession.findUnique({
    where: { lineId_workDate: { lineId, workDate } },
    include: {
      line: { select: { requiredHeadcount: true } },
      records: {
        select: {
          employeeId: true,
          status: true,
          employee: { select: { status: true } },
        },
      },
    },
  });
  const presentIds = new Set(
    session?.records
      .filter(
        (record) =>
          record.status === "PRESENT" && record.employee.status !== "INACTIVE",
      )
      .map((record) => record.employeeId) ?? [],
  );
  const requiredHeadcount =
    session?.requiredHeadcount ?? session?.line.requiredHeadcount ?? 0;
  const surplus = session
    ? Math.max(0, presentIds.size - requiredHeadcount)
    : 0;

  const entries = await prisma.manpowerPoolEntry.findMany({
    where: { sourceLineId: lineId, workDate },
    select: {
      id: true,
      employeeId: true,
      status: true,
      targetLineId: true,
      createdAt: true,
      employee: { select: { status: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  const valid = entries.filter(
    (entry) =>
      presentIds.has(entry.employeeId) && entry.employee.status !== "INACTIVE",
  );
  const invalid = entries.filter(
    (entry) =>
      !presentIds.has(entry.employeeId) || entry.employee.status === "INACTIVE",
  );
  const excessCount = Math.max(0, valid.length - surplus);
  const excess =
    excessCount > 0
      ? [...valid]
          .sort((a, b) => {
            // Prefer returning not-yet-assigned entries first, newest first.
            const aPooled = a.status === "POOLED" ? 0 : 1;
            const bPooled = b.status === "POOLED" ? 0 : 1;
            if (aPooled !== bPooled) return aPooled - bPooled;
            return b.createdAt.getTime() - a.createdAt.getTime();
          })
          .slice(0, excessCount)
      : [];
  const toRemove = [...invalid, ...excess];
  if (toRemove.length === 0) return { removed: 0 };

  await prisma.$transaction(async (tx) => {
    await tx.manpowerPoolEntry.deleteMany({
      where: { id: { in: toRemove.map((entry) => entry.id) } },
    });
    for (const entry of toRemove) {
      await writeAudit(tx, {
        actorId,
        action: "POOL_AUTO_RETURNED",
        entityType: "MANPOWER_POOL",
        entityId: entry.id,
        lineId,
        metadata: {
          workDate: dateOnlyString(workDate),
          reason,
          employeeId: entry.employeeId,
          sourceLineId: lineId,
          previousStatus: entry.status,
          previousTargetLineId: entry.targetLineId,
        },
      });
    }
  });

  return { removed: toRemove.length };
}

export async function setPoolCoordinator(
  user: SessionUser,
  userId: string,
): Promise<PoolCoordinatorDTO> {
  if (user.role !== "ADMIN") {
    throw new ServiceError(403, "Chỉ Admin mới được chọn Leader phân bổ.");
  }
  const target = await prisma.user.findUnique({
    where: { id: userId },
    include: leaderInclude,
  });
  if (!target || target.role !== "LEADER" || !target.isActive || !target.lineId) {
    throw new ServiceError(400, "Hãy chọn một Leader đang hoạt động và đã được gán line.");
  }

  const previous = await prisma.user.findFirst({
    where: { isPoolCoordinator: true },
    select: { id: true, fullName: true },
  });

  await prisma.$transaction(async (tx) => {
    await tx.user.updateMany({
      where: { isPoolCoordinator: true },
      data: { isPoolCoordinator: false },
    });
    await tx.user.update({
      where: { id: target.id },
      data: { isPoolCoordinator: true },
    });
    await writeAudit(tx, {
      actorId: user.id,
      action: "POOL_COORDINATOR_SET",
      entityType: "USER",
      entityId: target.id,
      lineId: target.lineId,
      metadata: {
        coordinatorId: target.id,
        coordinatorName: target.fullName,
        previousCoordinatorId: previous?.id ?? null,
        previousCoordinatorName: previous?.fullName ?? null,
      },
    });
  });

  return toCoordinator({ ...target, line: target.line });
}
