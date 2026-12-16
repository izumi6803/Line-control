import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { ServiceError } from "@/lib/errors";
import { getAvailableEmployees } from "@/services/transfer.service";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const params = new URL(request.url).searchParams;
    const lineId = params.get("lineId");
    const start = params.get("start");
    const end = params.get("end");
    if (!lineId || !start || !end) {
      throw new ServiceError(400, "Thiếu line hoặc khoảng ngày.");
    }

    const employees = await getAvailableEmployees(user, lineId, start, end);
    return NextResponse.json({ data: employees });
  } catch (error) {
    return apiError(error);
  }
}
