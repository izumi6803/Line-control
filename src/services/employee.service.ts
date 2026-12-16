import type { EmployeeStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseDateOnly } from "@/lib/date";
import { ServiceError } from "@/lib/errors";
import { assertCanAccessLine, isAdmin } from "@/lib/permissions";
import type { SessionUser } from "@/lib/auth";
import type { EmployeeDTO, SkillOption } from "@/types";
import { writeAudit } from "./audit";

const employeeInclude = {
  homeLine: true,
  skill: { select: { id: true, name: true } },
} satisfies Prisma.EmployeeInclude;

type EmployeeWithLine = Prisma.EmployeeGetPayload<{ include: typeof employeeInclude }>;

function toDto(employee: EmployeeWithLine): EmployeeDTO {
  return {
    id: employee.id,
    employeeCode: employee.employeeCode,
    fullName: employee.fullName,
    homeLineId: employee.homeLineId,
    homeLineCode: employee.homeLine.code,
    homeLineName: employee.homeLine.name,
    joinDate: employee.joinDate,
    status: employee.status,
    note: employee.note,
    station: employee.station,
    skillId: employee.skillId,
    skillName: employee.skill?.name ?? null,
    deactivatedAt: employee.deactivatedAt,
  };
}

export async function listSkills(): Promise<SkillOption[]> {
  return prisma.skill.findMany({
    where: { isActive: true },
    select: { id: true, name: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
}

export type EmployeeFilters = {
  q?: string;
  lineId?: string;
  status?: EmployeeStatus;
};

export async function listEmployees(user: SessionUser, filters: EmployeeFilters = {}): Promise<EmployeeDTO[]> {
  const where: Prisma.EmployeeWhereInput = {};

  if (isAdmin(user)) {
    if (filters.lineId) where.homeLineId = filters.lineId;
  } else {
    if (!user.lineId) return [];
    if (filters.lineId && filters.lineId !== user.lineId) return [];
    where.homeLineId = user.lineId;
  }

  if (filters.status) where.status = filters.status;

  const q = filters.q?.trim();
  if (q) {
    where.OR = [
      { employeeCode: { contains: q, mode: "insensitive" } },
      { fullName: { contains: q, mode: "insensitive" } },
    ];
  }

  const employees = await prisma.employee.findMany({
    where,
    include: employeeInclude,
    orderBy: [{ status: "asc" }, { employeeCode: "asc" }],
  });

  return employees.map(toDto);
}

export async function getEmployee(user: SessionUser, id: string): Promise<EmployeeDTO> {
  const employee = await prisma.employee.findUnique({
    where: { id },
    include: employeeInclude,
  });
  if (!employee) throw new ServiceError(404, "Không tìm thấy nhân viên.");
  assertCanAccessLine(user, employee.homeLineId);
  return toDto(employee);
}

export async function createEmployee(
  user: SessionUser,
  input: {
    employeeCode: string;
    fullName: string;
    homeLineId: string;
    joinDate: string;
    status: EmployeeStatus;
    note?: string;
    station?: string;
    skillId?: string | null;
  },
): Promise<EmployeeDTO> {
  assertCanAccessLine(user, input.homeLineId);

  const line = await prisma.productionLine.findUnique({ where: { id: input.homeLineId } });
  if (!line) throw new ServiceError(404, "Production line không tồn tại.");

  const duplicate = await prisma.employee.findUnique({ where: { employeeCode: input.employeeCode } });
  if (duplicate) throw new ServiceError(409, `Mã nhân viên ${input.employeeCode} đã tồn tại.`);

  if (input.skillId) {
    const skill = await prisma.skill.findUnique({ where: { id: input.skillId } });
    if (!skill) throw new ServiceError(404, "Skill không tồn tại.");
  }

  const employee = await prisma.$transaction(async (tx) => {
    const created = await tx.employee.create({
      data: {
        employeeCode: input.employeeCode,
        fullName: input.fullName,
        homeLineId: input.homeLineId,
        joinDate: parseDateOnly(input.joinDate),
        status: input.status,
        note: input.note?.trim() || null,
        station: input.station?.trim() || null,
        skillId: input.skillId ?? null,
        deactivatedAt: input.status === "INACTIVE" ? new Date() : null,
      },
      include: employeeInclude,
    });

    await writeAudit(tx, {
      actorId: user.id,
      action: "EMPLOYEE_CREATED",
      entityType: "EMPLOYEE",
      entityId: created.id,
      lineId: created.homeLineId,
      metadata: { employeeCode: created.employeeCode, fullName: created.fullName },
    });

    return created;
  });

  return toDto(employee);
}

export async function updateEmployee(
  user: SessionUser,
  input: {
    id: string;
    employeeCode?: string;
    fullName?: string;
    homeLineId?: string;
    joinDate?: string;
    status?: EmployeeStatus;
    note?: string;
    station?: string;
    skillId?: string | null;
  },
): Promise<EmployeeDTO> {
  const existing = await prisma.employee.findUnique({
    where: { id: input.id },
    include: employeeInclude,
  });
  if (!existing) throw new ServiceError(404, "Không tìm thấy nhân viên.");

  assertCanAccessLine(user, existing.homeLineId);
  if (input.homeLineId && input.homeLineId !== existing.homeLineId) {
    if (!isAdmin(user)) {
      throw new ServiceError(403, "Leader không thể chuyển nhân viên sang line khác.");
    }
    assertCanAccessLine(user, input.homeLineId);
  }

  if (input.employeeCode && input.employeeCode !== existing.employeeCode) {
    const duplicate = await prisma.employee.findUnique({ where: { employeeCode: input.employeeCode } });
    if (duplicate) throw new ServiceError(409, `Mã nhân viên ${input.employeeCode} đã tồn tại.`);
  }

  if (input.skillId) {
    const skill = await prisma.skill.findUnique({ where: { id: input.skillId } });
    if (!skill) throw new ServiceError(404, "Skill không tồn tại.");
  }

  const data: Prisma.EmployeeUpdateInput = {};
  if (input.employeeCode !== undefined) data.employeeCode = input.employeeCode;
  if (input.fullName !== undefined) data.fullName = input.fullName;
  if (input.homeLineId !== undefined) data.homeLine = { connect: { id: input.homeLineId } };
  if (input.joinDate !== undefined) data.joinDate = parseDateOnly(input.joinDate);
  if (input.note !== undefined) data.note = input.note.trim() || null;
  if (input.station !== undefined) data.station = input.station.trim() || null;
  if (input.skillId !== undefined) {
    data.skill = input.skillId ? { connect: { id: input.skillId } } : { disconnect: true };
  }
  if (input.status !== undefined) {
    data.status = input.status;
    data.deactivatedAt = input.status === "INACTIVE" ? existing.deactivatedAt ?? new Date() : null;
  }

  const employee = await prisma.$transaction(async (tx) => {
    const updated = await tx.employee.update({
      where: { id: existing.id },
      data,
      include: employeeInclude,
    });

    if (input.status === "INACTIVE") {
      // Keep attendance and the support list in sync with archived status.
      await tx.attendanceRecord.deleteMany({ where: { employeeId: existing.id } });
      await tx.manpowerPoolEntry.deleteMany({ where: { employeeId: existing.id } });
    }

    await writeAudit(tx, {
      actorId: user.id,
      action: "EMPLOYEE_UPDATED",
      entityType: "EMPLOYEE",
      entityId: updated.id,
      lineId: updated.homeLineId,
      metadata: {
        before: {
          fullName: existing.fullName,
          status: existing.status,
          homeLineId: existing.homeLineId,
        },
        after: {
          fullName: updated.fullName,
          status: updated.status,
          homeLineId: updated.homeLineId,
        },
      },
    });

    return updated;
  });

  return toDto(employee);
}

export async function deleteEmployee(
  user: SessionUser,
  id: string,
): Promise<{ mode: "deleted" } | { mode: "archived"; employee: EmployeeDTO }> {
  const existing = await prisma.employee.findUnique({
    where: { id },
    include: {
      ...employeeInclude,
      _count: {
        select: {
          attendanceRecords: true,
          transferItems: true,
          otRecords: true,
          otRegistrations: true,
          poolEntries: true,
        },
      },
    },
  });
  if (!existing) throw new ServiceError(404, "Không tìm thấy nhân viên.");
  assertCanAccessLine(user, existing.homeLineId);

  const historyCount =
    existing._count.attendanceRecords +
    existing._count.transferItems +
    existing._count.otRecords +
    existing._count.otRegistrations +
    existing._count.poolEntries;

  // Second delete (already archived) or a new employee with no history: remove permanently.
  if (existing.status === "INACTIVE" || historyCount === 0) {
    await prisma.$transaction(async (tx) => {
      await tx.otRegistration.deleteMany({ where: { employeeId: existing.id } });
      await tx.otRecord.deleteMany({ where: { employeeId: existing.id } });
      await tx.transferItem.deleteMany({ where: { employeeId: existing.id } });
      await tx.attendanceRecord.deleteMany({ where: { employeeId: existing.id } });
      await tx.manpowerPoolEntry.deleteMany({ where: { employeeId: existing.id } });
      await tx.employee.delete({ where: { id: existing.id } });
      await writeAudit(tx, {
        actorId: user.id,
        action: "EMPLOYEE_DELETED",
        entityType: "EMPLOYEE",
        entityId: existing.id,
        lineId: existing.homeLineId,
        metadata: {
          employeeCode: existing.employeeCode,
          fullName: existing.fullName,
          previousStatus: existing.status,
          removed: {
            attendanceRecords: existing._count.attendanceRecords,
            transferItems: existing._count.transferItems,
            otRecords: existing._count.otRecords,
            otRegistrations: existing._count.otRegistrations,
            poolEntries: existing._count.poolEntries,
          },
        },
      });
    });
    return { mode: "deleted" };
  }

  // First delete for an employee with history: archive, remove from attendance and support pool.
  const archived = await prisma.$transaction(async (tx) => {
    await tx.manpowerPoolEntry.deleteMany({ where: { employeeId: existing.id } });
    await tx.attendanceRecord.deleteMany({ where: { employeeId: existing.id } });
    const updated = await tx.employee.update({
      where: { id: existing.id },
      data: {
        status: "INACTIVE",
        deactivatedAt: existing.deactivatedAt ?? new Date(),
      },
      include: employeeInclude,
    });
    await writeAudit(tx, {
      actorId: user.id,
      action: "EMPLOYEE_ARCHIVED",
      entityType: "EMPLOYEE",
      entityId: updated.id,
      lineId: updated.homeLineId,
      metadata: {
        employeeCode: updated.employeeCode,
        fullName: updated.fullName,
        reason: "Has attendance/OT/transfer history",
        removed: {
          attendanceRecords: existing._count.attendanceRecords,
          poolEntries: existing._count.poolEntries,
        },
        nextStep: "Call DELETE again to remove permanently.",
      },
    });
    return updated;
  });
  return { mode: "archived", employee: toDto(archived) };
}

export async function listEligibleEmployees(lineId: string) {
  return prisma.employee.findMany({
    where: { homeLineId: lineId, status: { in: ["ACTIVE", "NEW"] } },
    select: { id: true, employeeCode: true, fullName: true, homeLineId: true },
    orderBy: { employeeCode: "asc" },
  });
}
