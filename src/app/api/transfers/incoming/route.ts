import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { listTransfers } from "@/services/transfer.service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    if (!user.lineId) {
      return NextResponse.json({ data: { requests: [], serverNow: new Date().toISOString() } });
    }

    const pending = await listTransfers(user, { status: "PENDING", take: 20 });
    const requests = pending.filter((request) => request.providingLineId === user.lineId);

    return NextResponse.json({
      data: { requests, serverNow: new Date().toISOString() },
    });
  } catch (error) {
    return apiError(error);
  }
}
