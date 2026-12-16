"use client";

import * as React from "react";
import { ClipboardCheck, Clock3, Download, FileSpreadsheet, Table2 } from "lucide-react";
import type { LineOption } from "@/types";
import { addDays, dateOnlyString, displayDate, todayDateOnly } from "@/lib/date";
import { lineDisplayName } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/form";

export function ReportsClient({
  lines,
  isAdmin,
  myLineId,
  myLineLabel,
}: {
  lines: LineOption[];
  isAdmin: boolean;
  myLineId: string | null;
  myLineLabel: string;
}) {
  const today = todayDateOnly();
  const [from, setFrom] = React.useState(dateOnlyString(addDays(today, -6)));
  const [to, setTo] = React.useState(dateOnlyString(today));
  const [lineId, setLineId] = React.useState(isAdmin ? "ALL" : myLineId ?? "");
  const [includeDrafts, setIncludeDrafts] = React.useState(false);

  const rangeInvalid = new Date(to) < new Date(from);
  const lineLabel =
    lineId === "ALL"
      ? "Tất cả production line"
      : lines.find((line) => line.id === lineId)?.name ?? myLineLabel;

  const attendanceParams = new URLSearchParams({ from, to });
  if (lineId !== "ALL") attendanceParams.set("lineId", lineId);
  if (includeDrafts) attendanceParams.set("includeDrafts", "1");

  const otParams = new URLSearchParams({ from, to });
  if (lineId !== "ALL") {
    otParams.set("lineId", lineId);
    otParams.set("lineLabel", lineLabel);
  }

  const attendanceHref = `/api/reports/attendance?${attendanceParams.toString()}`;
  const otHref = `/api/reports/ot?${otParams.toString()}`;
  const otSummaryHref = `/api/reports/ot?${otParams.toString()}&summary=1`;

  return (
    <div className="flex flex-col gap-4">
      <section className="card p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="report-from">Từ ngày</Label>
            <Input
              id="report-from"
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              className="w-[150px]"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="report-to">Đến ngày</Label>
            <Input
              id="report-to"
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              className="w-[150px]"
            />
          </div>
          {isAdmin ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="report-line">Production line</Label>
              <Select
                id="report-line"
                value={lineId}
                onChange={(event) => setLineId(event.target.value)}
                className="w-56"
              >
                <option value="ALL">Tất cả line</option>
                {lines.map((line) => (
                  <option key={line.id} value={line.id}>
                    {line.code} · {lineDisplayName(line.name)}
                  </option>
                ))}
              </Select>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <Label>Production line</Label>
              <div className="flex h-10 items-center rounded-lg border border-border bg-surface-muted px-3 text-sm text-foreground">
                {myLineLabel}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pb-0.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setFrom(dateOnlyString(today));
                setTo(dateOnlyString(today));
              }}
            >
              Hôm nay
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setFrom(dateOnlyString(addDays(today, -6)));
                setTo(dateOnlyString(today));
              }}
            >
              7 ngày
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setFrom(dateOnlyString(addDays(today, -29)));
                setTo(dateOnlyString(today));
              }}
            >
              30 ngày
            </Button>
          </div>
        </div>

        <p className="mt-3 border-t border-border pt-3 text-xs text-muted">
          Kỳ báo cáo {displayDate(new Date(`${from}T00:00:00.000Z`))} –{" "}
          {displayDate(new Date(`${to}T00:00:00.000Z`))} · {lineLabel}
        </p>
        {rangeInvalid ? (
          <p className="mt-2 rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger">
            Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.
          </p>
        ) : null}
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="card flex flex-col p-5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary-soft text-primary">
            <ClipboardCheck className="size-4.5" />
          </span>
          <h2 className="mt-3 text-base font-semibold text-foreground">Báo cáo điểm danh</h2>
          <p className="mt-1 text-sm text-pretty text-muted">
            Mỗi nhân viên một dòng: mã, họ tên, line gốc, line làm việc, trạng thái, Leader và thời điểm
            chốt. Mặc định chỉ gồm phiên đã chốt.
          </p>

          <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-surface-muted px-3 py-2.5">
            <input
              type="checkbox"
              checked={includeDrafts}
              onChange={(event) => setIncludeDrafts(event.target.checked)}
              className="mt-0.5 size-4 accent-[var(--primary)]"
            />
            <span>
              <span className="block text-sm font-medium text-foreground">Bao gồm bản nháp</span>
              <span className="mt-0.5 block text-xs text-muted">
                Bản nháp chưa công bố lên dashboard và chưa có thời điểm chốt.
              </span>
            </span>
          </label>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <a
              href={rangeInvalid ? undefined : attendanceHref}
              className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium ${
                rangeInvalid
                  ? "pointer-events-none bg-secondary text-muted"
                  : "bg-primary text-primary-foreground hover:bg-primary-hover"
              }`}
              aria-disabled={rangeInvalid}
            >
              <Download className="size-4" />
              Tải báo cáo điểm danh
            </a>
            <span className="text-xs text-muted">.xlsx</span>
          </div>
          <p className="mt-3 text-xs text-muted">
            Cột Leader lấy người chốt phiên; phiên nháp lấy Leader phụ trách line.
          </p>
        </section>

        <section className="card flex flex-col p-5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-warning-soft text-warning">
            <Clock3 className="size-4.5" />
          </span>
          <h2 className="mt-3 text-base font-semibold text-foreground">Báo cáo tăng ca (OT)</h2>
          <p className="mt-1 text-sm text-pretty text-muted">
            Chi tiết từng bản ghi OT hoặc bảng tổng hợp theo nhân viên: số ngày, số bản ghi, tổng phút và
            tổng giờ trong kỳ.
          </p>

          <div className="mt-4 flex flex-col gap-2">
            <a
              href={rangeInvalid ? undefined : otHref}
              className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface px-4 text-sm font-medium hover:bg-surface-hover ${
                rangeInvalid ? "pointer-events-none opacity-45" : ""
              }`}
              aria-disabled={rangeInvalid}
            >
              <Table2 className="size-4" />
              Chi tiết OT
            </a>
            <a
              href={rangeInvalid ? undefined : otSummaryHref}
              className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface px-4 text-sm font-medium hover:bg-surface-hover ${
                rangeInvalid ? "pointer-events-none opacity-45" : ""
              }`}
              aria-disabled={rangeInvalid}
            >
              <FileSpreadsheet className="size-4" />
              Tổng hợp OT theo nhân viên
            </a>
          </div>

          <p className="mt-3 text-xs text-muted">
            OT trong ứng dụng là số liệu vận hành, không thay thế phê duyệt tính lương.
          </p>
        </section>
      </div>

      <section className="rounded-lg border border-border bg-surface-muted px-4 py-3 text-xs text-pretty text-muted">
        File Excel có tiêu đề kỳ báo cáo, dòng tiêu đề cố định, bộ lọc cột và tổng cộng. Tên file gồm khoảng
        ngày để tránh ghi đè khi tải nhiều kỳ.
      </section>
    </div>
  );
}
