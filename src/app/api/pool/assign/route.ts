import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError, parseBody } from "@/lib/api";
import { poolAssignSchema } from "@/lib/validations";
import { assignPoolEntry } from "@/services/pool.service";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const input = await parseBody(request, poolAssignSchema);
    const result = await assignPoolEntry(user, input);
    return NextResponse.json({ data: result });
  } catch (error) {
    return apiError(error);
  }
}
