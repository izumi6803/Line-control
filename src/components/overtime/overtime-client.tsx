"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock3, Download, Loader2, Pencil, Plus, RotateCcw, Search } from "lucide-react";
import { toast } from "sonner";
import type { EmployeeDTO, LineOption, OtRecordDTO, OtSummaryRow } from "@/types";
import { dateOnlyString, displayDate, formatDuration, minutesToTime, timeToMinutes } from "@/lib/date";
import { cn, lineDisplayName } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Avatar } from "@/components/ui/avatar";
import { Field, Input, Label, Select, Textarea } from "@/components/ui/form";

const EMPTY_FORM = {
  employeeId: "",
  otDate: "",
  actualLineId: "",
  startTime: "14:00",
  endTime: "16:00",
  note: "",
};

export function OvertimeClient({
  records,
  summary,
  employees,
  lines,
  from,
  to,
  lineId,
  query,
  isAdmin,
  myLineId,
}: {
  records: OtRecordDTO[];
  summary: OtSummaryRow[];
  employees: EmployeeDTO[];
  lines: LineOption[];
  from: string;
  to: string;
  lineId: string;
  query: string;
  isAdmin: boolean;
  myLineId: string | null;
}) {
  const router = useRouter();
  const [filters, setFilters] = React.useState({ from, to, lineId, q: query });
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<OtRecordDTO | null>(null);
  const [form, setForm] = React.useState(EMPTY_FORM);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [showSummary, setShowSummary] = React.useState(true);

  const totalMinutes = summary.reduce((sum, row) => sum + row.totalMinutes, 0);
  const uniqueDates = new Set(records.map((record) => dateOnlyString(record.otDate))).size;

  function applyFilters(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    params.set("from", filters.from);
    params.set("to", filters.to);
    if (filters.lineId !== "ALL") params.set("lineId", filters.lineId);
    if (filters.q.trim()) params.set("q", filters.q.trim());
    router.push(`/overtime?${params.toString()}`);
  }

  function openCreate() {
    const employee = employees[0];
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      employeeId: employee?.id ?? "",
      otDate: dateOnlyString(new Date(`${to}T00:00:00.000Z`)),
      actualLineId: employee?.homeLineId ?? myLineId ?? "",
    });
    setError(null);
    setDialogOpen(true);
  }

  function openEdit(record: OtRecordDTO) {
    setEditing(record);
    setForm({
      employeeId: record.employeeId,
      otDate: dateOnlyString(record.otDate),
      actualLineId: record.actualLineId,
      startTime: minutesToTime(record.startMinute),
      endTime: minutesToTime(record.endMinute),
      note: record.note ?? "",
    });
    setError(null);
    setDialogOpen(true);
  }

  const start = timeToMinutes(form.startTime);
  const end = timeToMinutes(form.endTime);
  const computedMinutes = start !== null && end !== null && end > start ? end - start : 0;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError(null);

    if (!form.employeeId) return setError("Chưa chọn nhân viên.");
    if (!form.otDate) return setError("Chưa chọn ngày làm OT.");
    if (!form.actualLineId) return setError("Chưa chọn line làm việc thực tế.");
    if (start === null || end === null) return setError("Giờ bắt đầu hoặc kết thúc chưa hợp lệ.");
    if (end <= start) return setError("Giờ kết thúc phải sau giờ bắt đầu.");

    setSaving(true);
    try {
      const response = await fetch("/api/overtime", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editing ? { id: editing.id } : {}),
          employeeId: form.employeeId,
          otDate: form.otDate,
          actualLineId: form.actualLineId,
          startTime: form.startTime,
          endTime: form.endTime,
          note: form.note,
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không lưu được bản ghi OT.");

      toast.success(editing ? "Đã cập nhật bản ghi OT." : "Đã ghi nhận OT.");
      setDialogOpen(false);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không lưu được bản ghi OT.");
    } finally {
      setSaving(false);
    }
  }

  const exportParams = new URLSearchParams({ from, to });
  if (lineId !== "ALL") exportParams.set("lineId", lineId);

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={applyFilters} className="card flex flex-wrap items-end gap-3 p-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ot-from">Từ ngày</Label>
          <Input
            id="ot-from"
            type="date"
            value={filters.from}
            onChange={(event) => setFilters({ ...filters, from: event.target.value })}
            className="w-[150px]"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ot-to">Đến ngày</Label>
          <Input
            id="ot-to"
            type="date"
            value={filters.to}
            onChange={(event) => setFilters({ ...filters, to: event.target.value })}
            className="w-[150px]"
          />
        </div>
        {isAdmin ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ot-line">Line</Label>
            <Select
              id="ot-line"
              value={filters.lineId}
              onChange={(event) => setFilters({ ...filters, lineId: event.target.value })}
              className="w-52"
            >
              <option value="ALL">Tất cả line</option>
              {lines.map((line) => (
                <option key={line.id} value={line.id}>
                  {line.code} · {lineDisplayName(line.name)}
                </option>
              ))}
            </Select>
          </div>
        ) : null}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ot-q">Tìm nhân viên</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <Input
              id="ot-q"
              value={filters.q}
              onChange={(event) => setFilters({ ...filters, q: event.target.value })}
              placeholder="Mã hoặc tên"
              className="w-56 pl-9"
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button type="submit" variant="outline">
            Áp dụng
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              const reset = { from, to, lineId: "ALL", q: "" };
              setFilters(reset);
              router.push(`/overtime?from=${from}&to=${to}`);
            }}
          >
            <RotateCcw className="size-4" />
            Đặt lại
          </Button>
        </div>
        <Button type="button" variant="primary" className="ml-auto" onClick={openCreate} disabled={employees.length === 0}>
          <Plus className="size-4" />
          Ghi nhận OT
        </Button>
      </form>

      <div className="card grid grid-cols-2 gap-px overflow-hidden bg-border sm:grid-cols-4">
        {[
          { label: "Bản ghi OT", value: records.length },
          { label: "Nhân viên có OT", value: summary.length },
          { label: "Ngày có OT", value: uniqueDates },
          { label: "Tổng thời lượng", value: formatDuration(totalMinutes) },
        ].map((item) => (
          <div key={item.label} className="bg-surface p-4">
            <p className="text-xs text-muted">{item.label}</p>
            <p className="mt-1.5 text-xl font-semibold text-foreground tnum">{item.value}</p>
          </div>
        ))}
      </div>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Bản ghi OT</h2>
            <p className="mt-0.5 text-xs text-muted">
              OT ghi nhận tại đây không mặc định là OT đã được duyệt để tính lương.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/api/reports/ot?${exportParams.toString()}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 text-xs font-medium hover:bg-surface-hover"
            >
              <Download className="size-3.5" />
              Chi tiết
            </Link>
            <Link
              href={`/api/reports/ot?${exportParams.toString()}&summary=1`}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 text-xs font-medium hover:bg-surface-hover"
            >
              <Download className="size-3.5" />
              Tổng hợp
            </Link>
          </div>
        </div>

        {records.length === 0 ? (
          <EmptyState
            icon={Clock3}
            title="Chưa có bản ghi OT"
            description="Chọn khoảng ngày khác hoặc ghi nhận OT cho nhân viên."
            action={
              <Button variant="outline" onClick={openCreate} disabled={employees.length === 0}>
                <Plus className="size-4" />
                Ghi nhận OT
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-border">
            {records.map((record) => (
              <div key={record.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                <span className="w-16 shrink-0 text-sm text-muted tnum">
                  {displayDate(record.otDate)}
                </span>
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar name={record.fullName} className="size-7" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{record.fullName}</p>
                    <p className="text-xs text-muted tnum">
                      {record.employeeCode} · {record.actualLineName}
                    </p>
                  </div>
                </div>
                <span className="text-sm text-foreground tnum">
                  {minutesToTime(record.startMinute)} – {minutesToTime(record.endMinute)}
                </span>
                <Badge className="border-primary/15 bg-primary-soft text-primary tnum">
                  {formatDuration(record.totalMinutes)}
                </Badge>
                {record.source === "LINE_PLAN" ? (
                  <Badge className="border-border bg-surface-muted text-muted">Tự động</Badge>
                ) : record.source === "REGISTRATION" ? (
                  <Badge className="border-warning/20 bg-warning-soft text-warning">Từ đăng ký</Badge>
                ) : null}
                <span className="hidden max-w-[220px] truncate text-xs text-muted lg:block">
                  {record.note ?? ""}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Sửa OT của ${record.fullName}`}
                  onClick={() => openEdit(record)}
                >
                  <Pencil className="size-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card overflow-hidden">
        <button
          type="button"
          onClick={() => setShowSummary((value) => !value)}
          className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left hover:bg-surface-hover"
          aria-expanded={showSummary}
        >
          <div>
            <h2 className="text-sm font-semibold text-foreground">Tổng hợp theo nhân viên</h2>
            <p className="mt-0.5 text-xs text-muted">Cộng dồn trong khoảng ngày đang lọc.</p>
          </div>
          <span className="text-xs text-muted">{summary.length} nhân viên</span>
        </button>
        {showSummary ? (
          summary.length === 0 ? (
            <p className="border-t border-border px-4 py-4 text-sm text-muted">Chưa có dữ liệu tổng hợp.</p>
          ) : (
            <div className="overflow-x-auto border-t border-border">
              <table className="w-full min-w-[560px] border-collapse">
                <thead>
                  <tr className="border-b border-border">
                    <th className="table-th">Nhân viên</th>
                    <th className="table-th">Line</th>
                    <th className="table-th text-right">Số ngày</th>
                    <th className="table-th text-right">Số bản ghi</th>
                    <th className="table-th text-right">Tổng giờ</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.map((row) => (
                    <tr key={`${row.employeeId}-${row.lineName}`} className="border-b border-border last:border-b-0">
                      <td className="table-td">
                        <span className="font-medium">{row.fullName}</span>
                        <span className="ml-2 text-xs text-muted tnum">{row.employeeCode}</span>
                      </td>
                      <td className="table-td text-sm text-muted">{row.lineName}</td>
                      <td className="table-td text-right tnum">{row.days}</td>
                      <td className="table-td text-right tnum">{row.records}</td>
                      <td className="table-td text-right font-medium tnum">
                        {formatDuration(row.totalMinutes)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : null}
      </section>

      <Dialog
        open={dialogOpen}
        onClose={() => (saving ? undefined : setDialogOpen(false))}
        title={editing ? "Sửa bản ghi OT" : "Ghi nhận OT"}
        description="OT thực tế của nhân viên trong ngày. Sửa giờ cho trường hợp về sớm; bản ghi tự động theo line sẽ chuyển sang thủ công."
        footer={
          <>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
              Huỷ
            </Button>
            <Button variant="primary" form="ot-form" type="submit" disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : null}
              {editing ? "Lưu thay đổi" : "Ghi nhận OT"}
            </Button>
          </>
        }
      >
        <form id="ot-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Nhân viên" htmlFor="ot-employee" className="sm:col-span-2">
              <Select
                id="ot-employee"
                value={form.employeeId}
                onChange={(event) => {
                  const employee = employees.find((item) => item.id === event.target.value);
                  setForm({
                    ...form,
                    employeeId: event.target.value,
                    actualLineId: employee?.homeLineId ?? form.actualLineId,
                  });
                }}
                disabled={saving}
              >
                {employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.employeeCode} · {employee.fullName} ({employee.homeLineCode})
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Ngày làm OT" htmlFor="ot-date">
              <Input
                id="ot-date"
                type="date"
                value={form.otDate}
                onChange={(event) => setForm({ ...form, otDate: event.target.value })}
                disabled={saving}
              />
            </Field>

            <Field label="Line làm việc thực tế" htmlFor="ot-line-actual">
              <Select
                id="ot-line-actual"
                value={form.actualLineId}
                onChange={(event) => setForm({ ...form, actualLineId: event.target.value })}
                disabled={saving || !isAdmin}
              >
                {lines
                  .filter((line) => isAdmin || line.id === myLineId)
                  .map((line) => (
                    <option key={line.id} value={line.id}>
                      {line.code} · {lineDisplayName(line.name)}
                    </option>
                  ))}
              </Select>
            </Field>

            <Field label="Bắt đầu" htmlFor="ot-start">
              <Input
                id="ot-start"
                type="time"
                value={form.startTime}
                onChange={(event) => setForm({ ...form, startTime: event.target.value })}
                disabled={saving}
              />
            </Field>

            <Field label="Kết thúc" htmlFor="ot-end">
              <Input
                id="ot-end"
                type="time"
                value={form.endTime}
                onChange={(event) => setForm({ ...form, endTime: event.target.value })}
                disabled={saving}
              />
            </Field>

            <div className="sm:col-span-2">
              <div className="flex items-center justify-between rounded-lg border border-border bg-surface-muted px-3 py-2.5">
                <span className="text-sm text-muted">Tổng thời lượng OT</span>
                <span className={cn("text-sm font-semibold tnum", computedMinutes > 0 ? "text-foreground" : "text-danger")}>
                  {computedMinutes > 0 ? formatDuration(computedMinutes) : "0p"}
                </span>
              </div>
            </div>

            <Field label="Ghi chú" htmlFor="ot-note" className="sm:col-span-2">
              <Textarea
                id="ot-note"
                value={form.note}
                onChange={(event) => setForm({ ...form, note: event.target.value })}
                placeholder="Ví dụ: hoàn tất lô hàng gấp trước giờ giao."
                disabled={saving}
              />
            </Field>
          </div>

          {error ? (
            <p role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger">
              {error}
            </p>
          ) : null}
        </form>
      </Dialog>
    </div>
  );
}
