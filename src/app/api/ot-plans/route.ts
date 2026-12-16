import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError, parseBody } from "@/lib/api";
import { otPlanSchema } from "@/lib/validations";
import { setOtPlan } from "@/services/ot-registration.service";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const input = await parseBody(request, otPlanSchema);
    const plan = await setOtPlan(user, input);
    return NextResponse.json({ data: plan });
  } catch (error) {
    return apiError(error);
  }
}
