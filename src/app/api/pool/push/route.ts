import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError, parseBody } from "@/lib/api";
import { poolPushSchema } from "@/lib/validations";
import { pushToPool } from "@/services/pool.service";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const input = await parseBody(request, poolPushSchema);
    const result = await pushToPool(user, input);
    return NextResponse.json({ data: result });
  } catch (error) {
    return apiError(error);
  }
}
