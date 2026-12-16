import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError, parseBody } from "@/lib/api";
import { poolCoordinatorSchema } from "@/lib/validations";
import { setPoolCoordinator } from "@/services/pool.service";

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const input = await parseBody(request, poolCoordinatorSchema);
    const coordinator = await setPoolCoordinator(user, input.userId);
    return NextResponse.json({ data: coordinator });
  } catch (error) {
    return apiError(error);
  }
}
