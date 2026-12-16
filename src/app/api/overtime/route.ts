import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError, parseBody } from "@/lib/api";
import { overtimeSaveSchema } from "@/lib/validations";
import { listOvertime, saveOvertime } from "@/services/overtime.service";
import { addDays, dateOnlyString, todayDateOnly } from "@/lib/date";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const params = new URL(request.url).searchParams;
    const today = todayDateOnly();
    const from = params.get("from") ?? dateOnlyString(addDays(today, -6));
    const to = params.get("to") ?? dateOnlyString(today);

    const rows = await listOvertime(user, {
      from,
      to,
      lineId: params.get("lineId") ?? undefined,
      q: params.get("q") ?? undefined,
    });

    return NextResponse.json({ data: rows });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const input = await parseBody(request, overtimeSaveSchema);
    const record = await saveOvertime(user, input);
    return NextResponse.json({ data: record }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
