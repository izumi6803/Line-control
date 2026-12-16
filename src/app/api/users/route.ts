import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError, parseBody } from "@/lib/api";
import { userCreateSchema } from "@/lib/validations";
import { createUser, listUsers } from "@/services/user.service";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const users = await listUsers(user);
    return NextResponse.json({ data: users });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const input = await parseBody(request, userCreateSchema);
    const created = await createUser(user, input);
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
