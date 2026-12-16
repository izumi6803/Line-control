import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { buildAttendanceWorkbook, excelResponse } from "@/lib/excel";
import { addDays, dateOnlyString, todayDateOnly } from "@/lib/date";
import { getAttendanceReportRows } from "@/services/report.service";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const params = new URL(request.url).searchParams;
    const today = todayDateOnly();
    const from = params.get("from") ?? dateOnlyString(addDays(today, -6));
    const to = params.get("to") ?? dateOnlyString(today);
    const lineId = params.get("lineId") || undefined;
    const includeDrafts = params.get("includeDrafts") === "1";

    const rows = await getAttendanceReportRows(user, { from, to, lineId, includeDrafts });

    let lineLabel = "Tất cả production line";
    if (lineId) {
      const line = rows[0];
      lineLabel = line ? `${line.lineCode} · ${line.lineName}` : lineId;
    } else if (user.role === "LEADER") {
      lineLabel = user.line ? `${user.line.code} · ${user.line.name}` : "Line phụ trách";
    }

    const buffer = await buildAttendanceWorkbook({ rows, from, to, lineLabel, includeDrafts });
    return excelResponse(buffer, `diem-danh_${from}_${to}.xlsx`);
  } catch (error) {
    return apiError(error);
  }
}
