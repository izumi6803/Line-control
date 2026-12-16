import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError, parseBody } from "@/lib/api";
import { shiftModeSchema } from "@/lib/validations";
import { setOtReleaseTimes, setShiftMode } from "@/services/shift.service";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const input = await parseBody(request, shiftModeSchema);
    let data: unknown = null;

    if (input.mode) {
      data = await setShiftMode(user, input.mode);
    }

    if (input.dayReleaseMinute !== undefined && input.nightReleaseMinute !== undefined) {
      const times = await setOtReleaseTimes(user, {
        dayReleaseMinute: input.dayReleaseMinute,
        nightReleaseMinute: input.nightReleaseMinute,
      });
      data = { ...(data as object | null), ...times };
    }

    return NextResponse.json({ data });
  } catch (error) {
    return apiError(error);
  }
}
