import type { Prisma } from "@prisma/client";
import { hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/lib/errors";
import { assertAdmin } from "@/lib/permissions";
import type { SessionUser } from "@/lib/auth";
import type { UserDTO } from "@/types";

const userInclude = { line: { select: { name: true } } } satisfies Prisma.UserInclude;
type UserWithLine = Prisma.UserGetPayload<{ include: typeof userInclude }>;

function toDto(user: UserWithLine): UserDTO {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    isActive: user.isActive,
    lineId: user.lineId,
    lineName: user.line?.name ?? null,
    isPoolCoordinator: user.isPoolCoordinator,
    createdAt: user.createdAt,
  };
}

export async function listUsers(user: SessionUser): Promise<UserDTO[]> {
  assertAdmin(user);
  const rows = await prisma.user.findMany({
    include: userInclude,
    orderBy: [{ role: "asc" }, { fullName: "asc" }],
  });
  return rows.map(toDto);
}

export async function createUser(
  user: SessionUser,
  input: {
    email: string;
    fullName: string;
    password: string;
    role: "ADMIN" | "LEADER";
    lineId?: string | null;
  },
): Promise<UserDTO> {
  assertAdmin(user);

  const duplicate = await prisma.user.findUnique({ where: { email: input.email } });
  if (duplicate) throw new ServiceError(409, "Email này đã được dùng cho một tài khoản khác.");

  if (input.role === "LEADER" && input.lineId) {
    const currentLeader = await prisma.user.findFirst({
      where: { lineId: input.lineId, isActive: true },
    });
    if (currentLeader) {
      throw new ServiceError(409, `Line này đã có Leader ${currentLeader.fullName} phụ trách.`);
    }
  }

  const created = await prisma.user.create({
    data: {
      email: input.email,
      fullName: input.fullName,
      passwordHash: await hashPassword(input.password),
      role: input.role,
      lineId: input.role === "LEADER" ? input.lineId ?? null : null,
    },
    include: userInclude,
  });

  return toDto(created);
}

export async function updateUser(
  user: SessionUser,
  input: {
    id: string;
    fullName: string;
    lineId?: string | null;
    isActive: boolean;
    password?: string;
  },
): Promise<UserDTO> {
  assertAdmin(user);

  const existing = await prisma.user.findUnique({ where: { id: input.id } });
  if (!existing) throw new ServiceError(404, "Không tìm thấy tài khoản.");

  if (existing.id === user.id && !input.isActive) {
    throw new ServiceError(400, "Không thể tự khoá tài khoản đang đăng nhập.");
  }

  if (input.lineId && input.lineId !== existing.lineId) {
    const currentLeader = await prisma.user.findFirst({
      where: { lineId: input.lineId, isActive: true, id: { not: existing.id } },
    });
    if (currentLeader) {
      throw new ServiceError(409, `Line này đã có Leader ${currentLeader.fullName} phụ trách.`);
    }
  }

  const data: Prisma.UserUpdateInput = {
    fullName: input.fullName,
    isActive: input.isActive,
  };

  if (existing.role === "LEADER") {
    data.line = input.lineId ? { connect: { id: input.lineId } } : { disconnect: true };
  }

  if (input.password && input.password.length > 0) {
    data.passwordHash = await hashPassword(input.password);
  }

  const updated = await prisma.user.update({
    where: { id: existing.id },
    data,
    include: userInclude,
  });

  return toDto(updated);
}
