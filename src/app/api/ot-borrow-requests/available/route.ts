import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { ServiceError } from "@/lib/errors";
import { listBorrowableRegistrations } from "@/services/ot-borrow.service";
import { getCurrentReleaseState } from "@/services/shift.service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const release = await getCurrentReleaseState();
    if (!release.released) {
      throw new ServiceError(403, "Chưa tới 10:00, chưa thể xem danh sách mượn OT.");
    }

    const homeLineId = new URL(request.url).searchParams.get("homeLineId");
    if (!homeLineId) throw new ServiceError(400, "Chưa chọn line đăng ký.");

    const data = await listBorrowableRegistrations(user, homeLineId, release.today);
    return NextResponse.json(
      { data },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    return apiError(error);
  }
}
