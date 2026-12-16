import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError, parseBody } from "@/lib/api";
import { attendanceSaveSchema, sessionActionSchema } from "@/lib/validations";
import {
  completeAttendance,
  reopenAttendance,
  saveAttendanceDraft,
} from "@/services/attendance.service";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const { id } = await params;
    const input = await parseBody(request, attendanceSaveSchema);
    const result = await saveAttendanceDraft(user, id, input.records);
    return NextResponse.json({ data: result });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const { id } = await params;
    const input = await parseBody(request, sessionActionSchema);

    if (input.action === "complete") {
      const session = await completeAttendance(user, id, input.note);
      return NextResponse.json({ data: session });
    }

    const session = await reopenAttendance(user, id, input.note);
    return NextResponse.json({ data: session });
  } catch (error) {
    return apiError(error);
  }
}
