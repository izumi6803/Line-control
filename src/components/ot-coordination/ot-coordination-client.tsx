"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Pencil,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import type {
  LineOption,
  OtBorrowRequestDTO,
  OtPlanDTO,
  OtRegistrationGroupDTO,
} from "@/types";
import type { ShiftInfo } from "@/lib/shift";
import { otRegistrationMeta } from "@/lib/labels";
import { formatDuration, minutesToTime, timeToMinutes } from "@/lib/date";
import { cn, lineDisplayName } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { BorrowRequestDialog } from "./borrow-request-dialog";
import { BorrowRequestList } from "./borrow-request-list";

function otHoursLabel(minutes: number): string {
  return formatDuration(minutes);
}

function countdownLabel(seconds: number): string {
  const h = String(Math.floor(seconds / 3600)).padStart(2, "0");
  const m = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
  const s = String(seconds % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

export function OtCoordinationClient({
  plans,
  groups,
  lines,
  borrowRequests,
  isAdmin,
  myLineId,
  todayLabel,
  release,
  shift,
}: {
  plans: OtPlanDTO[];
  groups: { pending: OtRegistrationGroupDTO[]; assigned: OtRegistrationGroupDTO[] };
  lines: LineOption[];
  borrowRequests: OtBorrowRequestDTO[];
  isAdmin: boolean;
  myLineId: string | null;
  todayLabel: string;
  release: { released: boolean; releaseAt: string; serverNow: string };
  shift: ShiftInfo;
}) {
  const router = useRouter();
  const [released, setReleased] = React.useState(release.released);
  const [remaining, setRemaining] = React.useState<number | null>(null);
  const offsetRef = React.useRef(new Date(release.serverNow).getTime() - Date.now());

  const [selectedLineId, setSelectedLineId] = React.useState(myLineId ?? lines[0]?.id ?? "");
  const [planOpen, setPlanOpen] = React.useState(false);
  const [planMinutes, setPlanMinutes] = React.useState(0);
  const [planStart, setPlanStart] = React.useState(minutesToTime(shift.ot2StartMinute));
  const [planNote, setPlanNote] = React.useState("");
  const [planError, setPlanError] = React.useState<string | null>(null);
  const [planSaving, setPlanSaving] = React.useState(false);

  const [requestTarget, setRequestTarget] = React.useState<OtRegistrationGroupDTO | null>(null);

  const selectedLine = lines.find((line) => line.id === selectedLineId) ?? null;
  const plan = plans.find((item) => item.lineId === selectedLineId) ?? null;
  const plannedMinutes = plan?.plannedMinutes ?? 0;
  const plannedEndMinute = plan && plannedMinutes > 0 ? plan.startMinute + plannedMinutes : null;
  const pending = groups.pending;
  const assigned = groups.assigned;
  const pendingForSelectedLine =
    pending.find((item) => item.homeLineId === selectedLineId)?.count ?? 0;

  React.useEffect(() => {
    if (release.released) setReleased(true);
  }, [release.released]);

  React.useEffect(() => {
    if (released) {
      setRemaining(null);
      return;
    }
    const releaseMs = new Date(release.releaseAt).getTime();
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((releaseMs - (Date.now() + offsetRef.current)) / 1000));
      setRemaining(seconds);
      if (seconds === 0) {
        setReleased(true);
        router.refresh();
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [released, release.releaseAt, router]);

  function openPlan() {
    setPlanMinutes(plan?.plannedMinutes ?? 0);
    setPlanStart(
      plan ? minutesToTime(plan.startMinute) : minutesToTime(shift.ot2StartMinute),
    );
    setPlanNote(plan?.note ?? "");
    setPlanError(null);
    setPlanOpen(true);
  }

  async function savePlan(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (planSaving) return;
    setPlanError(null);

    const start = timeToMinutes(planStart);
    if (start === null) {
      setPlanError("Giờ bắt đầu OT chưa hợp lệ.");
      return;
    }
    if (planMinutes > 0 && start + planMinutes > 24 * 60) {
      setPlanError("Giờ bắt đầu + thời lượng OT vượt quá 24:00.");
      return;
    }
    if (!selectedLineId) {
      setPlanError("Chưa chọn production line.");
      return;
    }

    setPlanSaving(true);
    try {
      const response = await fetch("/api/ot-plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lineId: selectedLineId,
          plannedMinutes: planMinutes,
          startMinute: start,
          note: planNote,
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không lưu được kế hoạch OT.");

      toast.success("Đã cập nhật kế hoạch OT hôm nay.");
      setPlanOpen(false);
      router.refresh();
    } catch (cause) {
      setPlanError(cause instanceof Error ? cause.message : "Không lưu được kế hoạch OT.");
    } finally {
      setPlanSaving(false);
    }
  }

  const canRequest = (group: OtRegistrationGroupDTO) =>
    released && (isAdmin || group.homeLineId !== myLineId);

  if (!myLineId && !isAdmin) {
    return (
      <section className="card p-6">
        <p className="text-sm text-danger">
          Tài khoản chưa được gán production line. Liên hệ quản trị viên.
        </p>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <BorrowRequestList requests={borrowRequests} myLineId={myLineId} isAdmin={isAdmin} />

      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm text-muted">
          {shift.label} · {shift.windowLabel} · OT hôm nay{" "}
          <span className="font-medium text-foreground">{todayLabel}</span> · công bố lúc{" "}
          {shift.releaseLabel}
        </p>
        {released ? (
          <Badge className="border-success/15 bg-success-soft text-success" dot="bg-success">
            Đã công bố
          </Badge>
        ) : (
          <Badge className="border-warning/20 bg-warning-soft text-warning" dot="bg-warning">
            Còn {remaining === null ? "--:--:--" : countdownLabel(remaining)}
          </Badge>
        )}
      </div>

      <section className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
            <CalendarClock className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-foreground">Kế hoạch OT hôm nay</h2>
              {selectedLine ? (
                <span className="text-xs text-muted">
                  {selectedLine.code} · {lineDisplayName(selectedLine.name)}
                </span>
              ) : null}
            </div>
            <div className="mt-2 flex flex-wrap items-end gap-x-3 gap-y-1">
              <p className="text-2xl font-semibold text-foreground tnum">
                {plannedMinutes > 0 ? otHoursLabel(plannedMinutes) : "Không có OT"}
              </p>
              {plan && plannedMinutes > 0 && plannedEndMinute !== null ? (
                <p className="text-xs text-muted tnum">
                  {minutesToTime(plan.startMinute)} – {minutesToTime(plannedEndMinute)}
                </p>
              ) : null}
              {plan?.updatedByName ? (
                <p className="text-xs text-muted">Cập nhật bởi {plan.updatedByName}</p>
              ) : null}
            </div>
            {plan?.note ? <p className="mt-1 text-sm text-pretty text-muted">{plan.note}</p> : null}
            <p className="mt-2 text-xs text-pretty text-muted">
              {released
                ? "Thay đổi sau 10:00 áp dụng ngay. Nếu đặt OT lớn hơn 0, các đăng ký đang chờ của line sẽ bị huỷ."
                : "Nhân viên chưa thấy thông tin cho tới 10:00. Nên chốt kế hoạch trước giờ công bố."}
            </p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            {isAdmin ? (
              <Select
                value={selectedLineId}
                onChange={(event) => setSelectedLineId(event.target.value)}
                className="w-full sm:w-56"
                aria-label="Chọn line để xem kế hoạch"
              >
                {lines.map((line) => (
                  <option key={line.id} value={line.id}>
                    {line.code} · {lineDisplayName(line.name)}
                  </option>
                ))}
              </Select>
            ) : null}
            <Button variant="outline" onClick={openPlan}>
              <Pencil className="size-4" />
              Sửa kế hoạch
            </Button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Đăng ký OT theo line</h2>
              <p className="mt-0.5 text-xs text-muted">
                Chỉ hiển thị tên line và tổng số người đăng ký. Nhận theo nhóm, hệ thống tự tạo bản ghi OT.
              </p>
            </div>
            <Badge className="border-border bg-surface-muted text-muted">
              {pending.reduce((sum, group) => sum + group.count, 0)} người chờ
            </Badge>
          </div>

          {pending.length === 0 ? (
            <EmptyState
              icon={Users}
              title={released ? "Chưa có đăng ký OT" : `Đăng ký mở sau ${shift.releaseLabel}`}
              description={
                released
                  ? "Khi nhân viên line không có OT gửi đăng ký, danh sách sẽ hiện ở đây."
                  : `Nhân viên chỉ thấy thông tin và gửi đăng ký sau ${shift.releaseLabel}.`
              }
            />
          ) : (
            <div className="divide-y divide-border">
              {pending.map((group) => {
                const ownLine = group.homeLineId === myLineId;
                return (
                  <div key={group.homeLineId} className="flex flex-wrap items-center gap-3 px-4 py-3.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium text-foreground">{group.homeLineName}</p>
                        {ownLine ? (
                          <Badge className="border-primary/15 bg-primary-soft text-primary">Line của tôi</Badge>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs text-muted tnum">
                        {group.homeLineCode} · {group.count} nhân viên đăng ký
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge className={otRegistrationMeta.PENDING.badge} dot={otRegistrationMeta.PENDING.dot}>
                        Chờ nhận
                      </Badge>
                      {canRequest(group) ? (
                        <Button variant="primary" size="sm" onClick={() => setRequestTarget(group)}>
                          Gửi yêu cầu
                        </Button>
                      ) : ownLine ? (
                        <span className="text-xs text-muted">Line khác sẽ nhận</span>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <div className="flex flex-col gap-4">
          <section className="card p-4">
            <h2 className="text-sm font-semibold text-foreground">Đã nhận OT hôm nay</h2>
            {assigned.length === 0 ? (
              <p className="mt-2 text-sm text-muted">Chưa nhận nhân viên nào từ đăng ký OT.</p>
            ) : (
              <ul className="mt-3 divide-y divide-border">
                {assigned.map((group) => (
                  <li
                    key={`${group.homeLineId}-${group.assignedLineId}`}
                    className="flex items-center gap-2 py-2.5 first:pt-0 last:pb-0"
                  >
                    <CheckCircle2 className="size-4 shrink-0 text-success" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">
                        {group.homeLineName} → {group.assignedLineName}
                      </p>
                      <p className="text-xs text-muted tnum">
                        {group.homeLineCode} → {group.assignedLineCode} · {group.count} nhân viên
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-lg border border-border bg-surface-muted px-4 py-3 text-xs text-pretty text-muted">
            Đăng ký OT của nhân viên không phải là đã được duyệt. Chỉ khi line gốc duyệt yêu cầu mượn, hệ thống
            mới tạo bản ghi OT tại line nhận.
          </section>
        </div>
      </div>

      <Dialog
        open={planOpen}
        onClose={() => (planSaving ? undefined : setPlanOpen(false))}
        title="Sửa kế hoạch OT hôm nay"
        description={
          selectedLine
            ? `${selectedLine.code} · ${lineDisplayName(selectedLine.name)} · ${todayLabel}`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setPlanOpen(false)} disabled={planSaving}>
              Huỷ
            </Button>
            <Button variant="primary" form="ot-plan-form" type="submit" disabled={planSaving}>
              {planSaving ? <Loader2 className="size-4 animate-spin" /> : null}
              Lưu kế hoạch
            </Button>
          </>
        }
      >
        <form id="ot-plan-form" onSubmit={savePlan} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-foreground">Lịch OT của line</span>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-surface-muted p-1">
              {[
                { value: 0, label: "Không OT" },
                { value: 120, label: "2 giờ" },
                { value: 240, label: "4 giờ" },
              ].map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    setPlanMinutes(option.value);
                    if (option.value > 0) {
                      setPlanStart(
                        minutesToTime(
                          option.value >= 240 ? shift.ot4StartMinute : shift.ot2StartMinute,
                        ),
                      );
                    }
                  }}
                  aria-pressed={planMinutes === option.value}
                  disabled={planSaving}
                  className={cn(
                    "h-9 rounded-md border text-xs font-medium transition-colors",
                    planMinutes === option.value
                      ? "border-border bg-surface text-foreground"
                      : "border-transparent text-muted hover:text-foreground",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {planMinutes > 0 ? (
            <Field
              label="Bắt đầu OT"
              htmlFor="plan-start"
              hint={
                shift.mode === "NIGHT"
                  ? "Ca đêm: OT 2 giờ bắt đầu 20:00, OT 4 giờ bắt đầu 18:00."
                  : "Áp dụng cho tất cả nhân viên có mặt."
              }
            >
              <Input
                id="plan-start"
                type="time"
                value={planStart}
                onChange={(event) => setPlanStart(event.target.value)}
                className="w-40"
                disabled={planSaving}
              />
            </Field>
          ) : null}

          <Field label="Ghi chú" htmlFor="plan-note" hint="Không bắt buộc.">
            <Textarea
              id="plan-note"
              value={planNote}
              onChange={(event) => setPlanNote(event.target.value)}
              placeholder="Ví dụ: chạy bù lô gấp trước giờ giao."
              disabled={planSaving}
            />
          </Field>

          {planMinutes > 0 && pendingForSelectedLine > 0 ? (
            <p className="flex items-start gap-2 rounded-lg border border-warning/20 bg-warning-soft px-3 py-2 text-sm text-warning">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              {pendingForSelectedLine} đăng ký đang chờ của line này sẽ bị huỷ vì line đã có OT nội bộ.
            </p>
          ) : null}

          {planError ? (
            <p role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger">
              {planError}
            </p>
          ) : null}
        </form>
      </Dialog>

      <BorrowRequestDialog
        open={requestTarget !== null}
        group={requestTarget}
        requestingLineId={isAdmin ? selectedLineId : myLineId ?? ""}
        onClose={() => setRequestTarget(null)}
      />
    </div>
  );
}
