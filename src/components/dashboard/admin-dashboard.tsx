import Link from "next/link";
import {
  ArrowLeftRight,
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Factory,
  FileSpreadsheet,
  Moon,
  ShieldCheck,
  Target,
  UserCheck,
  Users,
  UserX,
} from "lucide-react";
import type { ShiftMode } from "@/lib/shift";
import type { WorkforceLine, WorkforceOverview } from "@/types";
import { addDays, dateOnlyString, displayDate, displayDateTime, displayWeekday } from "@/lib/date";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

const STATUS_META: Record<
  WorkforceLine["status"],
  { label: string; className: string }
> = {
  SHORTAGE: { label: "Thiếu người", className: "border-danger/20 bg-danger-soft text-danger" },
  SUFFICIENT: { label: "Đủ định biên", className: "border-success/20 bg-success-soft text-success" },
  POTENTIAL_SURPLUS: {
    label: "Dư tiềm năng",
    className: "border-primary/20 bg-primary-soft text-primary",
  },
  NO_DATA: { label: "Chưa chốt", className: "border-border-strong bg-surface-muted text-muted" },
};

function PercentBar({
  value,
  max,
  className,
}: {
  value: number;
  max: number;
  className: string;
}) {
  return (
    <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-muted">
      <div
        className={cn("h-full rounded-full", className)}
        style={{ width: `${Math.min(100, (value / Math.max(max, 1)) * 100)}%` }}
      />
    </div>
  );
}

export function AdminDashboard({
  overview,
  date,
  dateStr,
  today,
  shiftMode,
  shiftLabel,
  releaseLabel,
}: {
  overview: WorkforceOverview;
  date: Date;
  dateStr: string;
  today: Date;
  shiftMode: ShiftMode;
  shiftLabel: string;
  releaseLabel: string;
}) {
  const presentTotal = overview.totals.present;
  const absentTotal = overview.totals.absent;
  const leaveTotal = overview.totals.leave;
  const attendanceTotal = presentTotal + absentTotal + leaveTotal;
  const presentRate = attendanceTotal ? Math.round((presentTotal / attendanceTotal) * 100) : 0;
  const shortage = overview.lines.filter((line) => line.status === "SHORTAGE").length;
  const maxLine = Math.max(
    ...overview.lines.map((line) => Math.max(line.headcount, line.requiredHeadcount)),
    1,
  );
  const absentPct = attendanceTotal ? (absentTotal / attendanceTotal) * 100 : 0;
  const leavePct = attendanceTotal ? (leaveTotal / attendanceTotal) * 100 : 0;
  const presentPct = attendanceTotal ? (presentTotal / attendanceTotal) * 100 : 0;

  const kpis = [
    { label: "Tổng nhân sự", value: overview.totals.employees, hint: `${overview.lines.length} line`, icon: Users },
    { label: "Định biên", value: overview.totals.required, hint: "Toàn nhà máy", icon: Target },
    { label: "Có mặt", value: presentTotal, hint: `${presentRate}% đã điểm danh`, icon: UserCheck },
    { label: "Vắng / nghỉ", value: absentTotal + leaveTotal, hint: `${absentTotal} vắng · ${leaveTotal} nghỉ`, icon: UserX },
    { label: "Điều phối", value: overview.totals.loanOut, hint: `${overview.totals.loanIn} người đang nhận`, icon: ArrowLeftRight },
  ];

  return (
    <div className="flex flex-col gap-5">
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border bg-surface-muted/60 px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-primary" />
              <p className="text-[11px] font-semibold tracking-[0.18em] text-primary uppercase">
                Admin console
              </p>
            </div>
            <h1 className="mt-1 text-xl font-semibold tracking-tight text-foreground">
              Toàn cảnh nhân sự nhà máy
            </h1>
            <p className="mt-1 text-sm text-pretty text-muted">
              {shiftLabel} · công bố OT lúc {releaseLabel} · {shortage} line đang thiếu người.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center overflow-hidden rounded-lg border border-border bg-surface">
              <Link
                href={`/dashboard?date=${dateOnlyString(addDays(date, -1))}`}
                className="flex size-9 items-center justify-center text-muted hover:bg-surface-hover hover:text-foreground"
                aria-label="Ngày trước"
              >
                <ChevronLeft className="size-4" />
              </Link>
              <div className="flex h-9 items-center gap-1.5 border-x border-border px-3">
                <CalendarDays className="size-3.5 text-muted" />
                <span className="text-xs font-medium text-foreground tnum">{displayDate(date)}</span>
                <span className="hidden text-[11px] text-muted sm:inline">{displayWeekday(date)}</span>
              </div>
              <Link
                href={`/dashboard?date=${dateOnlyString(addDays(date, 1))}`}
                className="flex size-9 items-center justify-center text-muted hover:bg-surface-hover hover:text-foreground"
                aria-label="Ngày sau"
              >
                <ChevronRight className="size-4" />
              </Link>
            </div>
            {dateStr !== dateOnlyString(today) ? (
              <Link href="/dashboard" className="text-xs font-medium text-primary hover:underline">
                Hôm nay
              </Link>
            ) : null}
            <Badge className="border-primary/20 bg-primary-soft text-primary">
              {shiftMode === "DAY" ? "Ca ngày" : "Ca đêm"}
            </Badge>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-3 xl:grid-cols-5">
          {kpis.map((kpi) => (
            <div key={kpi.label} className="bg-surface px-4 py-4">
              <div className="flex items-center gap-1.5 text-xs text-muted">
                <kpi.icon className="size-3.5" />
                {kpi.label}
              </div>
              <p className="mt-1.5 text-2xl font-semibold text-foreground tnum">{kpi.value}</p>
              <p className="mt-0.5 text-[11px] text-muted">{kpi.hint}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[1.65fr_1fr]">
        <section className="card p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Định biên theo line</h2>
              <p className="mt-1 text-xs text-muted">Nhân sự hiện tại so với định biên từng line.</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-muted">
              <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-primary" />Thực tế</span>
              <span className="flex items-center gap-1"><span className="h-2 w-0.5 bg-warning" />Định biên</span>
            </div>
          </div>

          <div className="mt-5 space-y-4">
            {overview.lines.map((line) => (
              <div key={line.id}>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-foreground">
                    {line.code} · {line.name}
                  </span>
                  <span className="shrink-0 text-muted tnum">
                    {line.headcount} / {line.requiredHeadcount}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <PercentBar value={line.headcount} max={maxLine} className="bg-primary" />
                  <PercentBar value={line.requiredHeadcount} max={maxLine} className="bg-warning/70" />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="card p-5">
          <h2 className="text-sm font-semibold text-foreground">Trạng thái điểm danh</h2>
          <p className="mt-1 text-xs text-muted">Tổng hợp các phiên đã chốt trong ngày.</p>

          <div className="mt-5 flex flex-col items-center gap-5">
            <div
              className="relative flex size-40 items-center justify-center rounded-full"
              style={{
                background: attendanceTotal
                  ? `conic-gradient(var(--success) 0 ${presentPct}%, var(--danger) ${presentPct}% ${presentPct + absentPct}%, var(--warning) ${presentPct + absentPct}% 100%)`
                  : "var(--surface-muted)",
              }}
            >
              <div className="flex size-28 flex-col items-center justify-center rounded-full bg-surface">
                <span className="text-3xl font-semibold text-foreground tnum">{presentRate}%</span>
                <span className="text-[11px] text-muted">có mặt</span>
              </div>
            </div>

            <div className="grid w-full grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-success-soft px-2 py-2">
                <p className="text-lg font-semibold text-success tnum">{presentTotal}</p>
                <p className="text-[11px] text-success/80">Có mặt</p>
              </div>
              <div className="rounded-lg bg-danger-soft px-2 py-2">
                <p className="text-lg font-semibold text-danger tnum">{absentTotal}</p>
                <p className="text-[11px] text-danger/80">Vắng</p>
              </div>
              <div className="rounded-lg bg-warning-soft px-2 py-2">
                <p className="text-lg font-semibold text-warning tnum">{leaveTotal}</p>
                <p className="text-[11px] text-warning/80">Nghỉ</p>
              </div>
            </div>
          </div>
        </section>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { href: "/admin/users", label: "Quản lý tài khoản", hint: "Admin, Leader, mật khẩu", icon: Users },
          { href: "/admin/shift", label: "Ca & giờ công bố OT", hint: "Ngày / đêm, mốc công bố", icon: Moon },
          { href: "/admin/lines", label: "Thông tin line", hint: "Mã, tên, định biên", icon: Factory },
          { href: "/reports", label: "Báo cáo & Excel", hint: "Điểm danh, tổng hợp OT", icon: FileSpreadsheet },
        ].map((action) => (
          <Link
            key={action.href}
            href={action.href}
            className="card group flex items-center gap-3 p-4 transition-colors hover:bg-surface-hover"
          >
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary-soft text-primary">
              <action.icon className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-foreground">{action.label}</span>
              <span className="block text-[11px] text-muted">{action.hint}</span>
            </span>
            <ArrowRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5" />
          </Link>
        ))}
      </section>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Tình hình từng line</h2>
            <p className="mt-0.5 text-xs text-muted">Số liệu từ phiên điểm danh đã chốt.</p>
          </div>
          <Link href="/attendance" className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
            <ClipboardCheck className="size-3.5" />
            Mở điểm danh
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted/60 text-left text-xs text-muted">
                <th className="px-4 py-2 font-medium">Line</th>
                <th className="px-4 py-2 font-medium">Leader</th>
                <th className="px-4 py-2 text-right font-medium">Nhân sự</th>
                <th className="px-4 py-2 text-right font-medium">Có mặt</th>
                <th className="px-4 py-2 font-medium">Trạng thái</th>
                <th className="px-4 py-2 font-medium">Phiên</th>
              </tr>
            </thead>
            <tbody>
              {overview.lines.map((line) => (
                <tr key={line.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-2.5">
                    <p className="font-medium text-foreground">
                      {line.code} · {line.name}
                    </p>
                    <p className="text-[11px] text-muted">Định biên {line.requiredHeadcount}</p>
                  </td>
                  <td className="px-4 py-2.5 text-muted">{line.leaderName ?? "—"}</td>
                  <td className="px-4 py-2.5 text-right text-foreground tnum">{line.headcount}</td>
                  <td className="px-4 py-2.5 text-right text-foreground tnum">{line.present}</td>
                  <td className="px-4 py-2.5">
                    <Badge className={STATUS_META[line.status].className}>
                      {STATUS_META[line.status].label}
                    </Badge>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-muted">
                    {line.sessionStatus === "COMPLETED"
                      ? "Đã chốt"
                      : line.sessionStatus === "DRAFT"
                        ? "Bản nháp"
                        : "Chưa điểm danh"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Phiên vừa chốt</h2>
            <p className="mt-0.5 text-xs text-muted">Cập nhật gần nhất từ các line.</p>
          </div>
          <span className="text-xs text-muted">{overview.pendingRequests} yêu cầu chờ xử lý</span>
        </div>
        <div className="mt-3 divide-y divide-border">
          {overview.recentSessions.length === 0 ? (
            <p className="py-3 text-sm text-muted">Chưa có phiên nào được chốt.</p>
          ) : (
            overview.recentSessions.map((session) => (
              <div key={session.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
                <span className="font-medium text-foreground">{session.lineName}</span>
                <span className="text-muted">
                  {session.present}/{session.total} có mặt
                </span>
                <span className="ml-auto text-xs text-muted">
                  {session.completedAt ? displayDateTime(session.completedAt) : "—"}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
