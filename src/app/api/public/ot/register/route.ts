import { NextResponse } from "next/server";
import { apiError, parseBody } from "@/lib/api";
import { getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { otRegisterSchema } from "@/lib/validations";
import { registerEmployeeOt } from "@/services/ot-registration.service";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const ipLimited = rateLimitResponse(`public:register:ip:${getClientIp(request)}`, 20, 600_000);
    if (ipLimited) return ipLimited;

    const input = await parseBody(request, otRegisterSchema);

    const codeLimited = rateLimitResponse(
      `public:register:code:${input.employeeCode}`,
      10,
      600_000,
    );
    if (codeLimited) return codeLimited;

    const result = await registerEmployeeOt({
      employeeCode: input.employeeCode,
      requestedMinutes: Math.round(input.hours * 60),
      note: input.note,
    });
    return NextResponse.json(
      { data: result },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    return apiError(error);
  }
}
