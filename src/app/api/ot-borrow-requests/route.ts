import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError, parseBody } from "@/lib/api";
import { otBorrowCreateSchema } from "@/lib/validations";
import {
  createOtBorrowRequest,
  listOtBorrowRequests,
} from "@/services/ot-borrow.service";
import { getCurrentReleaseState } from "@/services/shift.service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const release = await getCurrentReleaseState();
    const data = await listOtBorrowRequests(user, release.today);
    return NextResponse.json(
      { data },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const input = await parseBody(request, otBorrowCreateSchema);
    const data = await createOtBorrowRequest(user, input);
    return NextResponse.json(
      { data },
      { status: 201, headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    return apiError(error);
  }
}
