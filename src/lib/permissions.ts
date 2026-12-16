import { ServiceError } from "@/lib/errors";
import type { SessionUser } from "@/lib/auth";

export function isAdmin(user: SessionUser): boolean {
  return user.role === "ADMIN";
}

export function canAccessLine(user: SessionUser, lineId: string): boolean {
  return isAdmin(user) || user.lineId === lineId;
}

export function assertCanAccessLine(user: SessionUser, lineId: string): void {
  if (!canAccessLine(user, lineId)) {
    throw new ServiceError(403, "Bạn chỉ được thao tác trên production line mình phụ trách.");
  }
}

export function assertAdmin(user: SessionUser): void {
  if (!isAdmin(user)) {
    throw new ServiceError(403, "Chức năng này chỉ dành cho quản trị viên.");
  }
}

export function leaderLineId(user: SessionUser): string {
  if (!user.lineId) {
    throw new ServiceError(400, "Tài khoản Leader chưa được gán production line.");
  }
  return user.lineId;
}
