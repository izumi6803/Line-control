import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSessionToken, setSessionCookie, verifyPassword } from "@/lib/auth";
import { loginSchema } from "@/lib/validations";
import { apiError, parseBody } from "@/lib/api";
import { ServiceError } from "@/lib/errors";
import { getClientIp, rateLimitResponse } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const input = await parseBody(request, loginSchema);

    const identifier = (input.identifier ?? input.email ?? "").trim().toLowerCase();

    const ipLimited = rateLimitResponse(`login:ip:${getClientIp(request)}`, 20, 300_000);
    if (ipLimited) return ipLimited;

    const identifierLimited = rateLimitResponse(`login:id:${identifier}`, 10, 300_000);
    if (identifierLimited) return identifierLimited;

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: identifier }, { username: identifier }],
      },
    });
    if (!user || !user.isActive) {
      throw new ServiceError(401, "Tên đăng nhập/email hoặc mật khẩu chưa đúng.");
    }

    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) {
      throw new ServiceError(401, "Tên đăng nhập/email hoặc mật khẩu chưa đúng.");
    }

    const token = await createSessionToken(user.id, user.role);
    const forwardedProto = request.headers.get("x-forwarded-proto");
    const secure = (forwardedProto ?? new URL(request.url).protocol).startsWith("https");
    await setSessionCookie(token, secure);

    return NextResponse.json({
      ok: true,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
    });
  } catch (error) {
    return apiError(error);
  }
}
