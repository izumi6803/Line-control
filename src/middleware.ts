import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/session";

const PUBLIC_PAGE = "/employee";
const PUBLIC_API_PREFIX = "/api/public/";
const LOGIN_PAGE = "/login";
const LOGIN_API = "/api/auth/login";

function harden(response: NextResponse, pathname: string) {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  response.headers.set("Cross-Origin-Resource-Policy", "same-origin");
  response.headers.set(
    "Content-Security-Policy",
    "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
  );
  response.headers.set("Cache-Control", "private, no-store, max-age=0");

  if (
    pathname === PUBLIC_PAGE ||
    pathname === `${PUBLIC_PAGE}/` ||
    pathname === "/offline" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/employee/manifest.webmanifest" ||
    pathname.startsWith(PUBLIC_API_PREFIX)
  ) {
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  return response;
}

function nextWithHeaders(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", request.nextUrl.pathname);
  return harden(
    NextResponse.next({ request: { headers: requestHeaders } }),
    request.nextUrl.pathname,
  );
}

function apiError(status: number, message: string, request: NextRequest) {
  return harden(NextResponse.json({ error: message }, { status }), request.nextUrl.pathname);
}

function isCrossSiteUnsafe(request: NextRequest) {
  if (request.method === "GET" || request.method === "HEAD" || request.method === "OPTIONS") {
    return false;
  }
  return request.headers.get("sec-fetch-site") === "cross-site";
}

function isAdminOnlyApi(pathname: string, method: string) {
  if (pathname === "/api/users" || pathname.startsWith("/api/users/")) return true;
  if (pathname === "/api/admin" || pathname.startsWith("/api/admin/")) return true;
  if (pathname === "/api/lines" && method !== "GET") return true;
  return false;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;

  const isPublicPage =
    pathname === PUBLIC_PAGE ||
    pathname === `${PUBLIC_PAGE}/` ||
    pathname === "/offline" ||
    pathname === "/offline/" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/employee/manifest.webmanifest";

  if (isPublicPage) {
    return nextWithHeaders(request);
  }

  if (pathname === LOGIN_API || pathname.startsWith(PUBLIC_API_PREFIX)) {
    if (isCrossSiteUnsafe(request)) {
      return apiError(403, "Yêu cầu không hợp lệ.", request);
    }
    return nextWithHeaders(request);
  }

  if (pathname === LOGIN_PAGE) {
    // The login page deliberately stays reachable even with a token: the
    // server-side layout re-checks the user in the database. Redirecting here
    // would loop a deactivated user between /login and /dashboard.
    return nextWithHeaders(request);
  }

  if (pathname.startsWith("/api/")) {
    if (!session) return apiError(401, "Chưa đăng nhập.", request);
    if (isCrossSiteUnsafe(request)) {
      return apiError(403, "Yêu cầu không hợp lệ.", request);
    }
    if (isAdminOnlyApi(pathname, request.method) && session.role !== "ADMIN") {
      return apiError(403, "Chức năng này chỉ dành cho quản trị viên.", request);
    }
    return nextWithHeaders(request);
  }

  if (!session) {
    return harden(NextResponse.redirect(new URL(LOGIN_PAGE, request.url)), pathname);
  }

  if (pathname.startsWith("/admin") && session.role !== "ADMIN") {
    return harden(NextResponse.redirect(new URL("/dashboard", request.url)), pathname);
  }

  return nextWithHeaders(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|css|js|woff2?)$).*)",
  ],
};
