import { NextResponse } from "next/server";
import { apiError, parseBody } from "@/lib/api";
import { getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { otIdentitySchema } from "@/lib/validations";
import { cancelEmployeeOt } from "@/services/ot-registration.service";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const ipLimited = rateLimitResponse(`public:cancel:ip:${getClientIp(request)}`, 20, 600_000);
    if (ipLimited) return ipLimited;

    const input = await parseBody(request, otIdentitySchema);

    const codeLimited = rateLimitResponse(
      `public:cancel:code:${input.employeeCode}`,
      10,
      600_000,
    );
    if (codeLimited) return codeLimited;

    await cancelEmployeeOt({ employeeCode: input.employeeCode });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    return apiError(error);
  }
}
