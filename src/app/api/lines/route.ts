import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError, parseBody } from "@/lib/api";
import { lineSchema } from "@/lib/validations";
import { createLine, listLineOptions } from "@/services/line.service";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const lines = await listLineOptions(true);
    return NextResponse.json({ data: lines });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const input = await parseBody(request, lineSchema);
    const line = await createLine(user, {
      code: input.code,
      name: input.name,
      requiredHeadcount: input.requiredHeadcount,
      isActive: input.isActive ?? true,
    });
    return NextResponse.json({ data: line }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
