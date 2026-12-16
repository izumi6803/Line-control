import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError, parseBody } from "@/lib/api";
import { userUpdateSchema } from "@/lib/validations";
import { updateUser } from "@/services/user.service";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const { id } = await params;
    const input = await parseBody(request, userUpdateSchema);
    const updated = await updateUser(user, {
      id,
      fullName: input.fullName,
      lineId: input.lineId,
      isActive: input.isActive,
      password: input.password || undefined,
    });
    return NextResponse.json({ data: updated });
  } catch (error) {
    return apiError(error);
  }
}
