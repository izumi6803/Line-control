import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { ServiceError } from "@/lib/errors";
import { getAttendanceSession } from "@/services/attendance.service";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const params = new URL(request.url).searchParams;
    const lineId = params.get("lineId");
    const date = params.get("date");

    if (!lineId || !date) {
      throw new ServiceError(400, "Thiếu line hoặc ngày làm việc.");
    }

    const session = await getAttendanceSession(user, lineId, date);
    return NextResponse.json({ data: session });
  } catch (error) {
    return apiError(error);
  }
}
