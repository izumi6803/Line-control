"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Loader2,
  RotateCcw,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import type { PublicOtInfo } from "@/types";
import type { ShiftInfo } from "@/lib/shift";
import { attendanceMeta, otRegistrationMeta } from "@/lib/labels";
import { displayDate, minutesToTime } from "@/lib/date";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/form";
import { LanguageSwitch } from "@/components/i18n/language-provider";
import { ThemeSwitch } from "@/components/theme/theme-provider";

function otHoursLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} phút`;
  if (rest === 0) return `${hours} giờ`;
  return `${hours} giờ ${rest} phút`;
}

function countdownLabel(totalSeconds: number): string {
  const h = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
  const m = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
  const s = String(totalSeconds % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

export function EmployeeOtClient({
  initialReleased,
  releaseAt,
  serverNow,
  todayLabel,
  shift,
}: {
  initialReleased: boolean;
  releaseAt: string;
  serverNow: string;
  todayLabel: string;
  shift: ShiftInfo;
}) {
  const router = useRouter();
  const [released, setReleased] = React.useState(initialReleased);
  const [remaining, setRemaining] = React.useState<number | null>(null);
  const offsetRef = React.useRef(new Date(serverNow).getTime() - Date.now());

  const [employeeCode, setEmployeeCode] = React.useState("");
  const [info, setInfo] = React.useState<PublicOtInfo | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [cancelling, setCancelling] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [registerOpen, setRegisterOpen] = React.useState(false);
  const [registerError, setRegisterError] = React.useState<string | null>(null);
  const [hours, setHours] = React.useState("1.5");
  const [note, setNote] = React.useState("");

  React.useEffect(() => {
    if (initialReleased) setReleased(true);
  }, [initialReleased]);

  React.useEffect(() => {
    if (released) {
      setRemaining(null);
      return;
    }

    const releaseMs = new Date(releaseAt).getTime();
    const tick = () => {
      const now = Date.now() + offsetRef.current;
      const seconds = Math.max(0, Math.ceil((releaseMs - now) / 1000));
      setRemaining(seconds);
      if (seconds === 0) {
        setReleased(true);
        router.refresh();
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [released, releaseAt, router]);

  React.useEffect(() => {
    const requested = info?.registration?.requestedMinutes;
    if (requested) setHours(String(requested / 60));
  }, [info?.registration?.requestedMinutes]);

  async function lookup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError(null);

    if (!employeeCode.trim()) {
      setError("Nhập mã nhân viên để kiểm tra.");
      return;
    }

    setLoading(true);
    try {
      const params = new URLSearchParams({ code: employeeCode.trim() });
      const response = await fetch(`/api/public/ot?${params.toString()}`, { cache: "no-store" });
      const payload = (await response.json()) as { data?: PublicOtInfo; error?: string };
      if (!response.ok || !payload.data) {
        throw new Error(payload.error ?? "Không tải được thông tin OT.");
      }
      setInfo(payload.data);
      setNote(payload.data.registration?.note ?? "");
    } catch (cause) {
      setInfo(null);
      setError(cause instanceof Error ? cause.message : "Không tải được thông tin OT.");
    } finally {
      setLoading(false);
    }
  }

  async function reloadInfo() {
    if (!employeeCode.trim()) return;
    const params = new URLSearchParams({ code: employeeCode.trim() });
    const response = await fetch(`/api/public/ot?${params.toString()}`, { cache: "no-store" });
    const payload = (await response.json()) as { data?: PublicOtInfo; error?: string };
    if (response.ok && payload.data) setInfo(payload.data);
  }

  async function registerOt(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setRegisterError(null);

    const value = Number(hours);
    if (!Number.isFinite(value) || value < 0.5 || value > 8 || !Number.isInteger(value * 2)) {
      setRegisterError("Số giờ OT phải từ 0,5 đến 8, theo bước 0,5 giờ.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/public/ot/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeCode: employeeCode.trim(),
          hours: value,
          note,
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không đăng ký được OT.");

      toast.success("Đã ghi nhận đăng ký OT.");
      setRegisterOpen(false);
      await reloadInfo();
    } catch (cause) {
      setRegisterError(cause instanceof Error ? cause.message : "Không đăng ký được OT.");
    } finally {
      setSubmitting(false);
    }
  }

  async function cancelOt() {
    if (cancelling) return;
    if (!window.confirm("Huỷ đăng ký OT hôm nay?")) return;
    setCancelling(true);
    setRegisterError(null);
    try {
      const response = await fetch("/api/public/ot/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeCode: employeeCode.trim() }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không huỷ được đăng ký.");
      toast.success("Đã huỷ đăng ký OT.");
      setRegisterOpen(false);
      await reloadInfo();
    } catch (cause) {
      setRegisterError(cause instanceof Error ? cause.message : "Không huỷ được đăng ký.");
    } finally {
      setCancelling(false);
    }
  }

  function openRegister() {
    setRegisterError(null);
    setHours(request ? String(request.requestedMinutes / 60) : "1.5");
    setNote(request?.note ?? "");
    setRegisterOpen(true);
  }

  function reset() {
    setInfo(null);
    setError(null);
    setRegisterOpen(false);
    setRegisterError(null);
    setEmployeeCode("");
    setNote("");
    setHours("1.5");
  }

  const request = info?.registration ?? null;
  const plannedMinutes = info?.plan?.plannedMinutes ?? 0;
  const hasPlannedOt = plannedMinutes > 0;
  const assigned = request?.status === "ASSIGNED";
  const pending = request?.status === "PENDING";
  const existingOt = info?.otRecord ?? null;
  const attendanceToday = info?.attendance.today ?? null;
  const attendanceHistory = info?.attendance.history ?? [];
  const planStart = info?.plan?.startMinute ?? null;
  const planEnd =
    info?.plan && info.plan.plannedMinutes > 0
      ? info.plan.startMinute + info.plan.plannedMinutes
      : null;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center gap-3 px-4 sm:px-6">
          <span className="flex size-8 items-center justify-center rounded-md bg-primary text-[11px] font-bold tracking-wide text-primary-foreground">
            LC
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight text-foreground">Line Control</p>
            <p className="text-[11px] leading-tight text-muted">Cổng thông tin OT · Nhân viên</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <LanguageSwitch />
            <ThemeSwitch />
            <span className="hidden text-[11px] text-muted sm:inline">Cổng nhân viên</span>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-8 sm:py-10">
        <div className="mb-5">
          <p className="text-xs font-medium tracking-wide text-primary uppercase">Hôm nay · {todayLabel}</p>
          <h1 className="mt-1 text-xl font-semibold text-foreground">Kiểm tra OT hôm nay</h1>
          <p className="mt-1 text-sm text-pretty text-muted">
            {shift.label} · {shift.windowLabel} · công bố lúc{" "}
            <span className="font-medium text-foreground">{shift.releaseLabel}</span>. Trang tự cập nhật khi tới giờ.
          </p>
        </div>

        {!released ? (
          <section className="card flex flex-col items-center px-5 py-8 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
              <Clock3 className="size-5" />
            </span>
            <h2 className="mt-4 text-base font-semibold text-foreground">Chưa tới giờ công bố</h2>
            <p className="mt-1 max-w-sm text-sm text-pretty text-muted">
              Thông tin OT sẽ có lúc {shift.releaseLabel} (GMT+7). Bạn không cần đăng nhập.
            </p>
            <p className="mt-5 text-3xl font-semibold tracking-tight text-foreground tnum">
              {remaining === null ? "--:--:--" : countdownLabel(remaining)}
            </p>
            <p className="mt-1 text-xs text-muted">Còn lại</p>
            <p className="mt-5 rounded-lg border border-border bg-surface-muted px-3 py-2 text-xs text-muted">
              Nếu line của bạn không có OT, mục đăng ký OT sẽ mở sau {shift.releaseLabel}.
            </p>
          </section>
        ) : !info ? (
          <section className="card p-5">
            <div className="flex items-center gap-2">
              <UserRound className="size-4 text-muted" />
              <h2 className="text-sm font-semibold text-foreground">Xác nhận nhân viên</h2>
            </div>
            <p className="mt-1 text-sm text-pretty text-muted">
              Nhập mã nhân viên để xem OT của line mình và giờ chấm công. Không cần mật khẩu.
            </p>

            <form onSubmit={lookup} className="mt-5 flex flex-col gap-4" noValidate>
              <Field label="Mã nhân viên" htmlFor="public-code">
                <Input
                  id="public-code"
                  value={employeeCode}
                  onChange={(event) => setEmployeeCode(event.target.value.toUpperCase())}
                  placeholder="DEMO-01001"
                  className="tnum h-11"
                  autoComplete="off"
                  autoFocus
                  disabled={loading}
                />
              </Field>
              {error ? (
                <p role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger">
                  {error}
                </p>
              ) : null}

              <Button type="submit" variant="primary" className="h-11 w-full" disabled={loading}>
                {loading ? <Loader2 className="size-4 animate-spin" /> : null}
                {loading ? "Đang kiểm tra…" : "Xem OT hôm nay"}
              </Button>
            </form>

            <p className="mt-4 text-xs text-pretty text-muted">
              Hệ thống chỉ trả thông tin của đúng nhân viên khớp mã, không hiển thị danh sách nhân viên.
            </p>
          </section>
        ) : (
          <div className="flex flex-col gap-4">
            <section className="card p-5">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary">
                  {info.employee.fullName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("")}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">{info.employee.fullName}</p>
                  <p className="text-xs text-muted tnum">
                    {info.employee.employeeCode} · {info.employee.lineCode}
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={reset}>
                  <RotateCcw className="size-3.5" />
                  Đổi
                </Button>
              </div>

              <div
                className={`mt-4 rounded-lg border px-4 py-3.5 ${
                  hasPlannedOt
                    ? "border-primary/20 bg-primary-soft"
                    : "border-warning/20 bg-warning-soft"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {hasPlannedOt ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                  ) : (
                    <Clock3 className="mt-0.5 size-4 shrink-0 text-warning" />
                  )}
                  <div className="min-w-0">
                    <p className={`text-sm font-medium ${hasPlannedOt ? "text-primary" : "text-warning"}`}>
                      {hasPlannedOt
                        ? `Line ${info.employee.lineCode} có OT hôm nay`
                        : `Line ${info.employee.lineCode} không có OT hôm nay`}
                    </p>
                    {hasPlannedOt ? (
                      <>
                        <p className="mt-0.5 text-lg font-semibold text-foreground tnum">
                          {otHoursLabel(plannedMinutes)}
                        </p>
                        {planStart !== null && planEnd !== null ? (
                          <p className="text-xs text-muted tnum">
                            {minutesToTime(planStart)} – {minutesToTime(planEnd)}
                          </p>
                        ) : null}
                      </>
                    ) : (
                      <p className="mt-0.5 text-sm text-pretty text-warning/90">
                        Bạn có thể đăng ký OT. Leader của line khác sẽ nhận nếu có nhu cầu.
                      </p>
                    )}
                    {info.plan?.note ? (
                      <p className="mt-1 text-xs text-pretty text-muted">{info.plan.note}</p>
                    ) : null}
                  </div>
                </div>
              </div>
            </section>

            <section className="card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock3 className="size-4 text-muted" />
                  <h2 className="text-sm font-semibold text-foreground">Chấm công</h2>
                </div>
                {attendanceToday ? (
                  <Badge
                    className={attendanceMeta[attendanceToday.status].badge}
                    dot={attendanceMeta[attendanceToday.status].dot}
                  >
                    {attendanceMeta[attendanceToday.status].label}
                  </Badge>
                ) : null}
              </div>

              {attendanceToday ? (
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-border bg-surface-muted px-3 py-2.5">
                    <p className="text-xs text-muted">Giờ vào hôm nay</p>
                    <p className="mt-0.5 text-sm font-medium text-foreground tnum">
                      {attendanceToday.checkInMinute !== null
                        ? minutesToTime(attendanceToday.checkInMinute)
                        : "—"}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-surface-muted px-3 py-2.5">
                    <p className="text-xs text-muted">Giờ ra hôm nay</p>
                    <p className="mt-0.5 text-sm font-medium text-foreground tnum">
                      {attendanceToday.checkOutMinute !== null
                        ? minutesToTime(attendanceToday.checkOutMinute)
                        : "—"}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-sm text-muted">Chưa có dữ liệu chấm công hôm nay.</p>
              )}

              <div className="mt-4 border-t border-border pt-3">
                <p className="text-xs font-medium tracking-wide text-muted uppercase">
                  Lịch sử chấm công gần đây
                </p>
                {attendanceHistory.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">Chưa có lịch sử chấm công.</p>
                ) : (
                  <div className="mt-1 divide-y divide-border">
                    {attendanceHistory.map((item) => (
                      <div key={item.workDate.toString()} className="flex items-center gap-2 py-2">
                        <span className="w-20 shrink-0 text-xs text-muted tnum">
                          {displayDate(new Date(item.workDate))}
                        </span>
                        <Badge
                          className={attendanceMeta[item.status].badge}
                          dot={attendanceMeta[item.status].dot}
                        >
                          {attendanceMeta[item.status].label}
                        </Badge>
                        <span className="ml-auto text-xs text-muted tnum">
                          {item.checkInMinute !== null ? minutesToTime(item.checkInMinute) : "—"}
                          {" – "}
                          {item.checkOutMinute !== null ? minutesToTime(item.checkOutMinute) : "—"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {assigned && request ? (
              <section className="card border-success/25 bg-success-soft p-5">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-success">
                      Bạn đã được line {request.assignedLineCode} nhận OT
                    </p>
                    <p className="mt-1 text-sm text-foreground tnum">
                      {request.otStartMinute !== null && request.otEndMinute !== null
                        ? `${minutesToTime(request.otStartMinute)} – ${minutesToTime(request.otEndMinute)}`
                        : ""}
                      {request.otTotalMinutes ? ` · ${otHoursLabel(request.otTotalMinutes)}` : ""}
                    </p>
                    <p className="mt-1 text-xs text-pretty text-success/80">
                      Line {request.assignedLineName}. OT đã được ghi nhận; nếu giờ làm thay đổi, báo Leader line nhận.
                    </p>
                  </div>
                </div>
              </section>
            ) : null}

            {existingOt && !assigned ? (
              <section className="card border-success/25 bg-success-soft p-5">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-success">Bạn đã có OT hôm nay</p>
                    <p className="mt-1 text-sm text-foreground tnum">
                      {minutesToTime(existingOt.startMinute)} – {minutesToTime(existingOt.endMinute)} ·{" "}
                      {otHoursLabel(existingOt.totalMinutes)}
                    </p>
                    <p className="mt-1 text-xs text-pretty text-success/80">
                      Line {existingOt.lineCode}. Không cần đăng ký thêm.
                    </p>
                  </div>
                </div>
              </section>
            ) : null}

            {pending && request ? (
              <section className="card border-warning/25 bg-warning-soft p-5">
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Badge className={otRegistrationMeta.PENDING.badge} dot={otRegistrationMeta.PENDING.dot}>
                        {otRegistrationMeta.PENDING.label}
                      </Badge>
                      <span className="text-xs text-muted tnum">{otHoursLabel(request.requestedMinutes)}</span>
                    </div>
                    <p className="mt-2 text-sm text-pretty text-foreground">
                      Đăng ký đã gửi. Leader line khác sẽ nhận nếu cần người.
                    </p>
                    {request.note ? <p className="mt-1 text-xs text-muted">{request.note}</p> : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="primary" size="sm" onClick={openRegister} disabled={cancelling}>
                      Sửa đăng ký
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void cancelOt()}
                      disabled={cancelling}
                    >
                      {cancelling ? <Loader2 className="size-3.5 animate-spin" /> : null}
                      Huỷ đăng ký
                    </Button>
                  </div>
                </div>
              </section>
            ) : null}

            {!hasPlannedOt && !assigned && !existingOt && !pending ? (
              <section className="card p-5">
                <h2 className="text-sm font-semibold text-foreground">Đăng ký OT</h2>
                <p className="mt-1 text-sm text-pretty text-muted">
                  Đăng ký không phải là đã được duyệt. Leader line khác sẽ quyết định nhận bạn.
                </p>
                <Button variant="primary" className="mt-4 h-11 w-full" onClick={openRegister}>
                  <ArrowRight className="size-4" />
                  Đăng ký OT
                </Button>
              </section>
            ) : null}

            {hasPlannedOt && !existingOt ? (
              <p className="rounded-lg border border-border bg-surface-muted px-4 py-3 text-xs text-pretty text-muted">
                {attendanceToday?.status === "PRESENT"
                  ? "Bạn có mặt hôm nay. OT cá nhân sẽ tự cập nhật sau khi phiên điểm danh được chốt."
                  : attendanceToday
                    ? "Bạn không được ghi nhận có mặt hôm nay nên chưa có OT cá nhân."
                    : "Chưa có dữ liệu chấm công hôm nay nên chưa thể xác nhận OT cá nhân."}
              </p>
            ) : null}
          </div>
        )}
      </main>

      <footer className="border-t border-border bg-surface py-4">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 px-4 text-xs text-muted sm:px-6">
          <span>Line Control · Cổng thông tin OT nội bộ · GMT+7</span>
        </div>
      </footer>

      <Dialog
        open={registerOpen}
        onClose={() => (submitting || cancelling ? undefined : setRegisterOpen(false))}
        title={pending ? "Sửa đăng ký OT" : "Đăng ký OT"}
        description="Đăng ký chỉ là nguyện vọng; Leader line khác sẽ nhận nếu có nhu cầu."
        footer={
          <>
            {pending ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => void cancelOt()}
                disabled={submitting || cancelling}
              >
                {cancelling ? <Loader2 className="size-4 animate-spin" /> : null}
                Huỷ đăng ký
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              onClick={() => setRegisterOpen(false)}
              disabled={submitting || cancelling}
            >
              Đóng
            </Button>
            <Button
              type="submit"
              form="public-register-form"
              variant="primary"
              disabled={submitting || cancelling}
            >
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              {pending ? "Cập nhật đăng ký" : "Gửi đăng ký OT"}
            </Button>
          </>
        }
      >
        <form id="public-register-form" onSubmit={registerOt} className="flex flex-col gap-4" noValidate>
          <Field
            label="Số giờ muốn làm thêm"
            htmlFor="public-hours"
            hint="Từ 0,5 đến 8 giờ, theo bước 0,5 giờ."
          >
            <div className="relative">
              <Input
                id="public-hours"
                type="number"
                min={0.5}
                max={8}
                step={0.5}
                value={hours}
                onChange={(event) => setHours(event.target.value)}
                className="h-11 pr-12 tnum"
                disabled={submitting}
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted">
                giờ
              </span>
            </div>
          </Field>

          <Field label="Ghi chú" htmlFor="public-note" hint="Không bắt buộc.">
            <Textarea
              id="public-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Ví dụ: có thể ở lại sau 14:00."
              maxLength={300}
              disabled={submitting}
            />
          </Field>

          {registerError ? (
            <p
              role="alert"
              className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger"
            >
              {registerError}
            </p>
          ) : null}
        </form>
      </Dialog>
    </div>
  );
}
