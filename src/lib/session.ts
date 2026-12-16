import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE_NAME = "lc_session";
export const SESSION_HOURS = 8;
export const SESSION_ISSUER = "line-control";
export const SESSION_AUDIENCE = "line-control-web";

export type SessionRole = "ADMIN" | "LEADER";

export type SessionToken = {
  userId: string;
  role: SessionRole;
};

function secretKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 20) {
    throw new Error("AUTH_SECRET chưa được cấu hình (tối thiểu 20 ký tự).");
  }
  return new TextEncoder().encode(secret);
}

function isRole(value: unknown): value is SessionRole {
  return value === "ADMIN" || value === "LEADER";
}

export async function createSessionToken(userId: string, role: SessionRole): Promise<string> {
  return new SignJWT({ role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuer(SESSION_ISSUER)
    .setAudience(SESSION_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_HOURS}h`)
    .sign(secretKey());
}

export async function verifySessionToken(token: string): Promise<SessionToken | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(), {
      issuer: SESSION_ISSUER,
      audience: SESSION_AUDIENCE,
      algorithms: ["HS256"],
    });

    if (typeof payload.sub !== "string" || !isRole(payload.role)) return null;
    return { userId: payload.sub, role: payload.role };
  } catch {
    return null;
  }
}
