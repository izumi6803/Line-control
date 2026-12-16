import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { isDateOnly } from "@/lib/date";
import { getPoolClockState, getPoolOverview } from "@/services/pool.service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const requested = new URL(request.url).searchParams.get("date");
    const date =
      requested && isDateOnly(requested)
        ? requested
        : (await getPoolClockState()).workDateString;
    const overview = await getPoolOverview(user, date);
    return NextResponse.json({ data: overview });
  } catch (error) {
    return apiError(error);
  }
}
