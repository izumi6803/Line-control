import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError, parseBody } from "@/lib/api";
import { transferDecisionSchema } from "@/lib/validations";
import { decideTransfer, getTransfer } from "@/services/transfer.service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const { id } = await params;
    const transfer = await getTransfer(user, id);
    return NextResponse.json({ data: transfer });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const { id } = await params;
    const input = await parseBody(request, transferDecisionSchema);
    const transfer = await decideTransfer(user, id, input);
    return NextResponse.json({ data: transfer });
  } catch (error) {
    return apiError(error);
  }
}
