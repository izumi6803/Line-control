import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { ServiceError } from "@/lib/errors";
import { getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { otIdentitySchema } from "@/lib/validations";
import { getPublicOtInfo } from "@/services/ot-registration.service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const ipLimited = rateLimitResponse(`public:ot:ip:${getClientIp(request)}`, 60, 60_000);
    if (ipLimited) return ipLimited;

    const params = new URL(request.url).searchParams;
    const parsed = otIdentitySchema.safeParse({
      employeeCode: params.get("code") ?? "",
    });

    if (!parsed.success) {
      throw new ServiceError(400, parsed.error.errors[0]?.message ?? "Thông tin chưa hợp lệ.");
    }

    const codeLimited = rateLimitResponse(
      `public:ot:code:${parsed.data.employeeCode}`,
      20,
      60_000,
    );
    if (codeLimited) return codeLimited;

    const info = await getPublicOtInfo(parsed.data.employeeCode);
    return NextResponse.json(
      { data: info },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    return apiError(error);
  }
}
