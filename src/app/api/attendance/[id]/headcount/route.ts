import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError, parseBody } from "@/lib/api";
import { sessionHeadcountSchema } from "@/lib/validations";
import { updateSessionHeadcount } from "@/services/attendance.service";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const { id } = await params;
    const input = await parseBody(request, sessionHeadcountSchema);
    const result = await updateSessionHeadcount(user, id, input.requiredHeadcount);
    return NextResponse.json({ data: result });
  } catch (error) {
    return apiError(error);
  }
}
