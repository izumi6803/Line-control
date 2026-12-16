import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  SESSION_HOURS,
  verifySessionToken,
} from "@/lib/session";

export { createSessionToken } from "@/lib/session";

export type SessionUser = {
  id: string;
  email: string;
  username: string | null;
  fullName: string;
  role: "ADMIN" | "LEADER";
  lineId: string | null;
  line: { id: string; code: string; name: string } | null;
  mustChangePassword: boolean;
  isPoolCoordinator: boolean;
};

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function setSessionCookie(token: string, secure = false): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    // Derived from the actual request protocol so a local `npm start` over HTTP
    // still works, while an HTTPS deployment behind a proxy keeps a Secure cookie.
    secure,
    path: "/",
    maxAge: SESSION_HOURS * 60 * 60,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE_NAME);
}

async function readUserIdFromCookie(): Promise<string | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const session = await verifySessionToken(token);
  return session?.userId ?? null;
}

export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const userId = await readUserIdFromCookie();
  if (!userId) return null;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { line: { select: { id: true, code: true, name: true } } },
  });

  if (!user || !user.isActive) return null;

  return {
    id: user.id,
    email: user.email,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    lineId: user.lineId,
    line: user.line,
    mustChangePassword: user.mustChangePassword,
    isPoolCoordinator: user.isPoolCoordinator,
  };
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/dashboard");
  return user;
}
