import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError, parseBody } from "@/lib/api";
import { otBorrowDecisionSchema } from "@/lib/validations";
import { decideOtBorrowRequest } from "@/services/ot-borrow.service";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const { id } = await params;
    const input = await parseBody(request, otBorrowDecisionSchema);
    const data = await decideOtBorrowRequest(user, id, input);
    return NextResponse.json({ data });
  } catch (error) {
    return apiError(error);
  }
}
