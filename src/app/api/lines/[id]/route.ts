import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError, parseBody } from "@/lib/api";
import { lineSchema } from "@/lib/validations";
import { updateLine } from "@/services/line.service";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const { id } = await params;
    const input = await parseBody(request, lineSchema);
    const line = await updateLine(user, {
      id,
      code: input.code,
      name: input.name,
      requiredHeadcount: input.requiredHeadcount,
      isActive: input.isActive ?? true,
    });
    return NextResponse.json({ data: line });
  } catch (error) {
    return apiError(error);
  }
}
