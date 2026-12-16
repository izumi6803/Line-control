import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/lib/errors";
import { assertAdmin } from "@/lib/permissions";
import type { SessionUser } from "@/lib/auth";
import type { LineOption } from "@/types";

export async function listLineOptions(includeInactive = false): Promise<LineOption[]> {
  const lines = await prisma.productionLine.findMany({
    where: includeInactive ? {} : { isActive: true },
    include: {
      leader: { select: { fullName: true } },
      _count: {
        select: {
          employees: { where: { status: { in: ["ACTIVE", "NEW"] } } },
        },
      },
    },
    orderBy: { code: "asc" },
  });

  return lines.map((line) => ({
    id: line.id,
    code: line.code,
    name: line.name,
    requiredHeadcount: line.requiredHeadcount,
    isActive: line.isActive,
    leaderName: line.leader?.fullName ?? null,
    headcount: line._count.employees,
  }));
}

export async function createLine(
  user: SessionUser,
  input: { code: string; name: string; requiredHeadcount: number; isActive: boolean },
) {
  assertAdmin(user);

  const duplicate = await prisma.productionLine.findUnique({ where: { code: input.code } });
  if (duplicate) throw new ServiceError(409, `Mã line ${input.code} đã tồn tại.`);

  return prisma.productionLine.create({
    data: {
      code: input.code,
      name: input.name,
      requiredHeadcount: input.requiredHeadcount,
      isActive: input.isActive,
    },
  });
}

export async function updateLine(
  user: SessionUser,
  input: { id: string; code: string; name: string; requiredHeadcount: number; isActive: boolean },
) {
  assertAdmin(user);

  const existing = await prisma.productionLine.findUnique({ where: { id: input.id } });
  if (!existing) throw new ServiceError(404, "Không tìm thấy production line.");

  if (input.code !== existing.code) {
    const duplicate = await prisma.productionLine.findUnique({ where: { code: input.code } });
    if (duplicate) throw new ServiceError(409, `Mã line ${input.code} đã tồn tại.`);
  }

  return prisma.productionLine.update({
    where: { id: existing.id },
    data: {
      code: input.code,
      name: input.name,
      requiredHeadcount: input.requiredHeadcount,
      isActive: input.isActive,
    },
  });
}

export async function listActiveLinesForSelect(): Promise<{ id: string; code: string; name: string }[]> {
  return prisma.productionLine.findMany({
    where: { isActive: true },
    select: { id: true, code: true, name: true },
    orderBy: { code: "asc" },
  });
}

export const lineSelectWhere: Prisma.ProductionLineWhereInput = { isActive: true };
