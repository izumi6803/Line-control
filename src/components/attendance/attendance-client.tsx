"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  History,
  Loader2,
  Pencil,
  RotateCcw,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import type { LineOption } from "@/types";
import type { AttendanceSessionDTO } from "@/types";
import type { AttendanceStatus } from "@/lib/labels";
import { attendanceMeta, sessionStatusMeta } from "@/lib/labels";
import {
  addDays,
  displayDate,
  displayTime,
  formatDuration,
  minutesToTime,
  parseDateOnly,
  todayDateOnly,
  dateOnlyString,
} from "@/lib/date";
import type { ShiftInfo } from "@/lib/shift";
import {
  getAttendanceDraft,
  queueAttendanceDraft,
  removeAttendanceDraft,
} from "@/lib/offline-draft";
import { cn, lineDisplayName } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Avatar } from "@/components/ui/avatar";
import { Input, Label, Select, Textarea } from "@/components/ui/form";

type HistoryItem = {
  id: string;
  action: string;
  createdAt: Date;
  actorName: string;
};

const ACTION_LABELS: Record<string, string> = {
  ATTENDANCE_DRAFT_CREATED: "Tạo bản nháp",
  ATTENDANCE_RECORD_UPDATED: "Cập nhật trạng thái",
  ATTENDANCE_COMPLETED: "Chốt điểm danh",
  ATTENDANCE_REOPENED: "Mở lại phiên",
  ATTENDANCE_HEADCOUNT_CHANGED: "Điều chỉnh định biên",
};

const STATUS_OPTIONS: AttendanceStatus[] = ["PRESENT", "ABSENT", "LEAVE", "UNKNOWN"];

const STATUS_SHORT: Record<AttendanceStatus, string> = {
  PRESENT: "Có mặt",
  ABSENT: "Vắng",
  LEAVE: "Nghỉ",
  UNKNOWN: "Chưa",
};

const selectedClasses: Record<AttendanceStatus, string> = {
  PRESENT: "border-success/30 bg-success-soft text-success",
  ABSENT: "border-danger/30 bg-danger-soft text-danger",
  LEAVE: "border-primary/30 bg-primary-soft text-primary",
  UNKNOWN: "border-border-strong bg-secondary text-foreground",
};

export function AttendanceClient({
  session,
  lines,
  lineId,
  date,
  canSelectLine,
  initialError,
  history,
  shift,
}: {
  session: AttendanceSessionDTO | null;
  lines: LineOption[];
  lineId: string;
  date: string;
  canSelectLine: boolean;
  initialError: string | null;
  history: HistoryItem[];
  shift: ShiftInfo;
}) {
  const router = useRouter();
  const [pendingNav, startTransition] = React.useTransition();

  const [status, setStatus] = React.useState(session?.status ?? "DRAFT");
  const [completedAt, setCompletedAt] = React.useState<Date | null>(session?.completedAt ?? null);
  const [completedBy, setCompletedBy] = React.useState<string | null>(session?.completedByName ?? null);
  const [records, setRecords] = React.useState<Record<string, { status: AttendanceStatus; note: string }>>(
    () =>
      Object.fromEntries(
        (session?.records ?? []).map((record) => [record.employeeId, { status: record.status, note: record.note ?? "" }]),
      ),
  );
  const [query, setQuery] = React.useState("");
  const [dirty, setDirty] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [savedAt, setSavedAt] = React.useState<Date | null>(null);
  const [offlinePending, setOfflinePending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(initialError);
  const [dialog, setDialog] = React.useState<"complete" | "reopen" | null>(null);
  const [note, setNote] = React.useState("");
  const [dialogBusy, setDialogBusy] = React.useState(false);
  const [headcountOpen, setHeadcountOpen] = React.useState(false);
  const [headcountInput, setHeadcountInput] = React.useState("");
  const [headcountSaving, setHeadcountSaving] = React.useState(false);
  const [showHistory, setShowHistory] = React.useState(false);

  const versionRef = React.useRef(0);
  const savingRef = React.useRef(false);

  React.useEffect(() => {
    if (!session) return;
    setStatus(session.status);
    setCompletedAt(session.completedAt);
    setCompletedBy(session.completedByName);
    setRecords(
      Object.fromEntries(
        session.records.map((record) => [record.employeeId, { status: record.status, note: record.note ?? "" }]),
      ),
    );
    setDirty(false);
  }, [session?.id, session?.status, session?.records.length]);

  const values = Object.values(records);
  const counts = {
    PRESENT: values.filter((value) => value.status === "PRESENT").length,
    ABSENT: values.filter((value) => value.status === "ABSENT").length,
    LEAVE: values.filter((value) => value.status === "LEAVE").length,
    UNKNOWN: values.filter((value) => value.status === "UNKNOWN").length,
  };
  const total = values.length;
  const isCompleted = status === "COMPLETED";

  const selectedLine = lines.find((line) => line.id === lineId);
  const dateValue = parseDateOnly(date);
  const isToday = date === dateOnlyString(todayDateOnly());

  function navigate(next: { lineId?: string; date?: string }) {
    const params = new URLSearchParams();
    params.set("lineId", next.lineId ?? lineId);
    params.set("date", next.date ?? date);
    startTransition(() => router.push(`/attendance?${params.toString()}`));
  }

  const saveDraft = React.useCallback(async () => {
    if (!session || status === "COMPLETED" || savingRef.current) return;
    const version = versionRef.current;
    savingRef.current = true;
    setSaving(true);
    setError(null);

    const payload = {
      records: Object.entries(records).map(([employeeId, value]) => ({
        employeeId,
        status: value.status,
        note: value.note,
      })),
    };

    try {
      const response = await fetch(`/api/attendance/${session.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Không lưu được bản nháp.");

      removeAttendanceDraft(session.id);
      setOfflinePending(false);
      if (versionRef.current === version) setDirty(false);
      setSavedAt(new Date());
    } catch (cause) {
      const offline = !navigator.onLine || cause instanceof TypeError;
      if (offline) {
        queueAttendanceDraft(session.id, payload);
        setOfflinePending(true);
        if (versionRef.current === version) setDirty(false);
        setSavedAt(new Date());
      } else {
        setError(cause instanceof Error ? cause.message : "Không lưu được bản nháp.");
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [session, status, records]);

  const flushOfflineDraft = React.useCallback(async () => {
    if (!session || !navigator.onLine) return;
    const draft = getAttendanceDraft(session.id);
    if (!draft) return;

    try {
      const response = await fetch(`/api/attendance/${session.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft.payload),
      });
      if (!response.ok) return;
      removeAttendanceDraft(session.id);
      setOfflinePending(false);
      setSavedAt(new Date());
      toast.success("Đã đồng bộ bản nháp điểm danh lưu ngoại tuyến.");
    } catch {
      setOfflinePending(true);
    }
  }, [session]);

  React.useEffect(() => {
    if (!session) return;
    setOfflinePending(Boolean(getAttendanceDraft(session.id)));
    void flushOfflineDraft();
    const onOnline = () => void flushOfflineDraft();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [session, flushOfflineDraft]);

  React.useEffect(() => {
    if (!dirty || isCompleted || !session) return;
    const timer = window.setTimeout(() => {
      void saveDraft();
    }, 900);
    return () => window.clearTimeout(timer);
  }, [dirty, isCompleted, session, saveDraft]);

  function updateStatus(employeeId: string, next: AttendanceStatus) {
    if (isCompleted) return;
    versionRef.current += 1;
    setRecords((current) => ({
      ...current,
      [employeeId]: { status: next, note: current[employeeId]?.note ?? "" },
    }));
    setDirty(true);
    setError(null);
  }

  function openHeadcount() {
    if (!session) return;
    setHeadcountInput(String(session.requiredHeadcount));
    setHeadcountOpen(true);
  }

  async function saveHeadcount() {
    if (!session || headcountSaving) return;
    const value = Number(headcountInput);
    if (!Number.isInteger(value) || value < 1 || value > 5000) {
      toast.error("Định biên phải là số nguyên từ 1 đến 5000.");
      return;
    }

    setHeadcountSaving(true);
    try {
      const response = await fetch(`/api/attendance/${session.id}/headcount`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requiredHeadcount: value }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không cập nhật được định biên.");
      toast.success(`Đã cập nhật định biên line và phiên ngày ${displayDate(parseDateOnly(date))} thành ${value} người.`);
      setHeadcountOpen(false);
      router.refresh();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Không cập nhật được định biên.");
    } finally {
      setHeadcountSaving(false);
    }
  }

  async function runAction() {
    if (!session || !dialog) return;
    setDialogBusy(true);
    try {
      const response = await fetch(`/api/attendance/${session.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: dialog, note }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không thực hiện được thao tác.");

      if (dialog === "complete") {
        setStatus("COMPLETED");
        setCompletedAt(new Date());
        setCompletedBy("Bạn");
        toast.success("Đã chốt điểm danh và công bố lên dashboard.");
      } else {
        setStatus("DRAFT");
        setCompletedAt(null);
        setCompletedBy(null);
        toast.success("Đã mở lại phiên. Dashboard tạm ẩn số liệu line này.");
      }

      setDialog(null);
      setNote("");
      setShowHistory(false);
      router.refresh();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Không thực hiện được thao tác.");
    } finally {
      setDialogBusy(false);
    }
  }

  const filteredRecords = (session?.records ?? []).filter((record) => {
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return (
      record.fullName.toLowerCase().includes(needle) ||
      record.employeeCode.toLowerCase().includes(needle)
    );
  });

  return (
    <div className="flex flex-col gap-4">
      <section className="card flex flex-wrap items-end gap-3 p-4">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
          <div className="flex min-w-[220px] flex-col gap-1.5">
            <Label htmlFor="line">Production line</Label>
            <Select
              id="line"
              value={lineId}
              disabled={!canSelectLine || pendingNav}
              onChange={(event) => navigate({ lineId: event.target.value })}
            >
              {lines.map((line) => (
                <option key={line.id} value={line.id}>
                  {line.code} · {lineDisplayName(line.name)}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Ngày làm việc</Label>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                aria-label="Ngày trước"
                onClick={() => navigate({ date: dateOnlyString(addDays(dateValue, -1)) })}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <Input
                type="date"
                value={date}
                className="w-[156px]"
                onChange={(event) => event.target.value && navigate({ date: event.target.value })}
              />
              <Button
                variant="outline"
                size="icon"
                aria-label="Ngày sau"
                onClick={() => navigate({ date: dateOnlyString(addDays(dateValue, 1)) })}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>

          {!isToday ? (
            <Button variant="ghost" size="sm" className="mb-0.5" onClick={() => navigate({ date: dateOnlyString(todayDateOnly()) })}>
              Về hôm nay
            </Button>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          {pendingNav ? <Loader2 className="size-4 animate-spin text-muted" /> : null}
          <Badge
            className={isCompleted ? sessionStatusMeta.COMPLETED.badge : sessionStatusMeta.DRAFT.badge}
            dot={isCompleted ? sessionStatusMeta.COMPLETED.dot : sessionStatusMeta.DRAFT.dot}
          >
            {isCompleted ? "Đã chốt" : "Bản nháp"}
          </Badge>
        </div>
      </section>

      {error && !session ? (
        <section className="card flex flex-col items-start gap-3 p-6">
          <span className="flex size-10 items-center justify-center rounded-full bg-warning-soft text-warning">
            <AlertTriangle className="size-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-foreground">Chưa mở được phiên điểm danh</h2>
            <p className="mt-1 text-sm text-pretty text-muted">{error}</p>
          </div>
          <Button variant="outline" onClick={() => router.refresh()}>
            <RotateCcw className="size-4" />
            Thử lại
          </Button>
        </section>
      ) : null}

      {session ? (
        <>
          {isCompleted ? (
            <section className="flex flex-col gap-3 rounded-lg border border-success/25 bg-success-soft px-4 py-3.5 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-success">Điểm danh đã chốt và công bố lên dashboard</p>
                  <p className="mt-0.5 text-xs text-success/80">
                    {completedBy ?? "—"} chốt lúc {completedAt ? displayTime(completedAt) + " · " + displayDate(completedAt) : "—"}.
                    Muốn sửa phải mở lại phiên và chốt lại.
                  </p>
                </div>
              </div>
              <Button variant="outline" size="sm" className="w-full sm:w-auto" onClick={() => setDialog("reopen")}>
                <RotateCcw className="size-4" />
                Mở lại để sửa
              </Button>
            </section>
          ) : null}

          {session.otPlan && session.otPlan.plannedMinutes > 0 ? (
            <section className="flex flex-wrap items-center gap-2.5 rounded-lg border border-primary/20 bg-primary-soft px-4 py-3">
              <CalendarClock className="size-4 shrink-0 text-primary" />
              <p className="text-sm text-primary">
                Line có OT hôm nay:{" "}
                <span className="font-semibold">{formatDuration(session.otPlan.plannedMinutes)}</span>
                {" · "}
                <span className="tnum">
                  {minutesToTime(session.otPlan.startMinute)} –{" "}
                  {minutesToTime(session.otPlan.startMinute + session.otPlan.plannedMinutes)}
                </span>
              </p>
              <p className="ml-auto text-xs text-primary/80">
                Áp dụng cho tất cả nhân viên có mặt; OT tự tạo sau khi chốt.
              </p>
            </section>
          ) : null}

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {STATUS_OPTIONS.map((option) => {
              const meta = attendanceMeta[option];
              return (
                <div key={option} className="rounded-lg border border-border bg-surface px-3 py-2.5">
                  <div className="flex items-center gap-1.5 text-xs text-muted">
                    <span className={cn("size-1.5 rounded-full", meta.dot)} />
                    {meta.label}
                  </div>
                  <p className="mt-1 text-lg font-semibold text-foreground tnum">{counts[option]}</p>
                </div>
              );
            })}
          </div>

          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Danh sách nhân viên ({total})
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  {selectedLine?.leaderName ? `Leader ${selectedLine.leaderName} · ` : ""}
                  Định biên {session.requiredHeadcount} người · {shift.label} {shift.windowLabel}
                  <button
                    type="button"
                    onClick={openHeadcount}
                    className="ml-2 inline-flex h-7 items-center gap-1 rounded-md border border-border bg-surface px-2 text-xs font-medium text-foreground hover:bg-surface-hover"
                  >
                    <Pencil className="size-3" />
                    Sửa định biên
                  </button>
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Tìm mã hoặc tên nhân viên"
                  className="h-9 pl-9"
                  aria-label="Tìm nhân viên trong phiên"
                />
              </div>
            </div>

            {filteredRecords.length === 0 ? (
              <EmptyState
                icon={Search}
                title="Không tìm thấy nhân viên"
                description="Thử từ khoá khác, hoặc xoá ô tìm kiếm."
              />
            ) : (
              <div className="divide-y divide-border">
                {filteredRecords.map((record) => {
                  const value = records[record.employeeId]?.status ?? "UNKNOWN";
                  const loaned = record.homeLineId !== session.lineId;
                  return (
                    <div
                      key={record.employeeId}
                      className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <Avatar name={record.fullName} />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-medium text-foreground">
                              {record.fullName}
                            </span>
                            {loaned ? (
                              <Badge className="border-primary/15 bg-primary-soft text-primary">
                                từ {record.homeLineCode}
                              </Badge>
                            ) : null}
                            {session.otPlan && session.otPlan.plannedMinutes > 0 ? (
                              <Badge className="border-warning/20 bg-warning-soft text-warning">
                                OT {formatDuration(session.otPlan.plannedMinutes)}
                              </Badge>
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-xs text-muted tnum">{record.employeeCode}</p>
                          {value === "PRESENT" ? (
                            <p className="text-[11px] text-muted tnum">
                              {record.checkInMinute !== null
                                ? `Vào ${minutesToTime(record.checkInMinute)}`
                                : "Chưa có giờ vào"}
                              {record.checkOutMinute !== null
                                ? ` · Ra ${minutesToTime(record.checkOutMinute)}`
                                : ""}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      {isCompleted ? (
                        <Badge
                          className={cn("w-fit", attendanceMeta[value].badge)}
                          dot={attendanceMeta[value].dot}
                        >
                          {attendanceMeta[value].label}
                        </Badge>
                      ) : (
                        <div
                          className="grid w-full grid-cols-4 gap-1 rounded-lg bg-surface-muted p-1 sm:w-[380px]"
                          role="group"
                          aria-label={`Trạng thái của ${record.fullName}`}
                        >
                          {STATUS_OPTIONS.map((option) => (
                            <button
                              key={option}
                              type="button"
                              onClick={() => updateStatus(record.employeeId, option)}
                              aria-pressed={value === option}
                              title={attendanceMeta[option].label}
                              className={cn(
                                "h-9 rounded-md border border-transparent px-1 text-[11px] font-medium whitespace-nowrap transition-colors sm:text-xs",
                                value === option
                                  ? selectedClasses[option]
                                  : "text-muted hover:bg-surface hover:text-foreground",
                              )}
                            >
                              {STATUS_SHORT[option]}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {!isCompleted ? (
            <div className="sticky bottom-0 z-20 -mx-4 flex flex-wrap items-center gap-3 border-t border-border bg-surface px-4 py-3 sm:-mx-6 sm:px-6">
              <div className="flex min-w-0 flex-1 flex-col gap-1 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  {saving ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin text-muted" />
                      <span className="text-muted">Đang lưu bản nháp…</span>
                    </>
                  ) : offlinePending ? (
                    <>
                      <AlertTriangle className="size-3.5 text-warning" />
                      <span className="text-warning">
                        Đã lưu ngoại tuyến{savedAt ? ` lúc ${displayTime(savedAt)}` : ""}. Sẽ tự đồng bộ khi có mạng.
                      </span>
                    </>
                  ) : error ? (
                    <>
                      <AlertTriangle className="size-3.5 text-danger" />
                      <span className="text-danger">{error}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="size-3.5 text-success" />
                      <span className="text-muted">
                        {savedAt ? `Đã lưu nháp lúc ${displayTime(savedAt)}.` : "Bản nháp đã lưu."}
                      </span>
                    </>
                  )}
                  {dirty && !saving ? <span className="text-muted">Có thay đổi chưa lưu.</span> : null}
                </div>
                {counts.UNKNOWN > 0 && !error ? (
                  <div className="flex items-center gap-1.5 text-warning">
                    <AlertTriangle className="size-3.5" />
                    <span>Còn {counts.UNKNOWN} nhân viên chưa xác nhận.</span>
                  </div>
                ) : null}
              </div>

              <div className="flex items-center gap-2">
                <Button variant="outline" onClick={() => void saveDraft()} disabled={saving || !dirty}>
                  Lưu nháp
                </Button>
                <Button
                  variant="primary"
                  onClick={() => setDialog("complete")}
                  disabled={counts.UNKNOWN > 0 || total === 0}
                  title={counts.UNKNOWN > 0 ? "Còn nhân viên chưa xác nhận" : undefined}
                >
                  <CheckCircle2 className="size-4" />
                  Chốt điểm danh
                </Button>
              </div>
            </div>
          ) : null}

          <section className="card">
            <button
              type="button"
              onClick={() => setShowHistory((value) => !value)}
              aria-expanded={showHistory}
              className="flex w-full items-center gap-2 rounded-lg px-4 py-3 text-left text-sm font-medium text-foreground hover:bg-surface-hover"
            >
              <History className="size-4 text-muted" />
              Lịch sử thay đổi
              <span className="ml-auto text-xs font-normal text-muted">{history.length} mục</span>
            </button>
            {showHistory ? (
              <ol className="border-t border-border px-4 py-3">
                {history.length === 0 ? (
                  <li className="py-2 text-sm text-muted">Chưa có thay đổi nào được ghi.</li>
                ) : (
                  history.map((item) => (
                    <li key={item.id} className="flex items-baseline gap-3 py-1.5 text-sm">
                      <span className="w-28 shrink-0 text-xs text-muted tnum">
                        {displayTime(item.createdAt)} · {displayDate(item.createdAt)}
                      </span>
                      <span className="text-foreground">{ACTION_LABELS[item.action] ?? item.action}</span>
                      <span className="ml-auto text-xs text-muted">{item.actorName}</span>
                    </li>
                  ))
                )}
              </ol>
            ) : null}
          </section>
        </>
      ) : null}

      <Dialog
        open={headcountOpen}
        onClose={() => (headcountSaving ? undefined : setHeadcountOpen(false))}
        title="Điều chỉnh định biên"
        description={`Áp dụng cho phiên ngày ${displayDate(parseDateOnly(date))}; định biên chuẩn của line cũng cập nhật cho các phiên mới.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setHeadcountOpen(false)} disabled={headcountSaving}>
              Huỷ
            </Button>
            <Button variant="primary" onClick={() => void saveHeadcount()} disabled={headcountSaving}>
              {headcountSaving ? <Loader2 className="size-4 animate-spin" /> : null}
              Lưu định biên
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="session-headcount">Định biên (người)</Label>
          <Input
            id="session-headcount"
            type="number"
            min={1}
            max={5000}
            value={headcountInput}
            onChange={(event) => setHeadcountInput(event.target.value)}
            disabled={headcountSaving}
          />
          <p className="text-xs text-muted">
            Dùng khi plan thay đổi trong ngày. Áp dụng cho phiên này và định biên chuẩn của line cho các phiên mới; các phiên khác giữ nguyên.
          </p>
        </div>
      </Dialog>

      <Dialog
        open={dialog !== null}
        onClose={() => (dialogBusy ? undefined : setDialog(null))}
        title={dialog === "complete" ? "Chốt điểm danh?" : "Mở lại phiên đã chốt?"}
        description={
          dialog === "complete"
            ? "Số liệu sẽ được công bố lên Workforce Dashboard. Muốn sửa sau đó phải mở lại và chốt lại."
            : "Số liệu line này sẽ tạm ẩn khỏi dashboard cho tới khi chốt lại. Thao tác được ghi vào lịch sử."
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setDialog(null)} disabled={dialogBusy}>
              Huỷ
            </Button>
            <Button
              variant="primary"
              onClick={() => void runAction()}
              disabled={dialogBusy || (dialog === "complete" && counts.UNKNOWN > 0)}
            >
              {dialogBusy ? <Loader2 className="size-4 animate-spin" /> : null}
              {dialog === "complete" ? "Chốt điểm danh" : "Mở lại phiên"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {STATUS_OPTIONS.map((option) => (
              <div key={option} className="rounded-lg border border-border px-3 py-2">
                <p className="text-xs text-muted">{attendanceMeta[option].label}</p>
                <p className="mt-1 text-lg font-semibold tnum">{counts[option]}</p>
              </div>
            ))}
          </div>

          {dialog === "complete" && counts.UNKNOWN > 0 ? (
            <p className="rounded-lg border border-warning/20 bg-warning-soft px-3 py-2 text-sm text-warning">
              Còn {counts.UNKNOWN} nhân viên chưa xác nhận. Chọn trạng thái cho tất cả trước khi chốt.
            </p>
          ) : null}

          <div className="flex flex-col gap-2">
            <Label htmlFor="action-note">Ghi chú (không bắt buộc)</Label>
            <Textarea
              id="action-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={dialog === "complete" ? "Ví dụ: đã đối chiếu với danh sách bàn giao ca." : "Lý do mở lại phiên"}
            />
          </div>
        </div>
      </Dialog>
    </div>
  );
}
