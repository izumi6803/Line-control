import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError, parseBody } from "@/lib/api";
import { poolReturnSchema } from "@/lib/validations";
import { returnPoolEntry } from "@/services/pool.service";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const input = await parseBody(request, poolReturnSchema);
    const result = await returnPoolEntry(user, input);
    return NextResponse.json({ data: result });
  } catch (error) {
    return apiError(error);
  }
}
