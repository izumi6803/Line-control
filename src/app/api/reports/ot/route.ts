import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { buildOtSummaryWorkbook, buildOtWorkbook, excelResponse } from "@/lib/excel";
import { addDays, dateOnlyString, todayDateOnly } from "@/lib/date";
import { getOtReportRows, getOtSummaryRows } from "@/services/report.service";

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
    const summary = params.get("summary") === "1";

    let lineLabel = "Tất cả production line";
    if (lineId) {
      lineLabel = params.get("lineLabel") || lineId;
    } else if (user.role === "LEADER") {
      lineLabel = user.line ? `${user.line.code} · ${user.line.name}` : "Line phụ trách";
    }

    if (summary) {
      const rows = await getOtSummaryRows(user, { from, to, lineId });
      const buffer = await buildOtSummaryWorkbook({ rows, from, to, lineLabel });
      return excelResponse(buffer, `tong-hop-ot_${from}_${to}.xlsx`);
    }

    const rows = await getOtReportRows(user, { from, to, lineId });
    const buffer = await buildOtWorkbook({ rows, from, to, lineLabel });
    return excelResponse(buffer, `ot_${from}_${to}.xlsx`);
  } catch (error) {
    return apiError(error);
  }
}
