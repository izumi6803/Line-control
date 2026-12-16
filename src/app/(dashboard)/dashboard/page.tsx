import Link from "next/link";
import {
  ArrowLeftRight,
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Target,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getWorkforceOverview } from "@/services/dashboard.service";
import { listTransfers } from "@/services/transfer.service";
import {
  addDays,
  dateOnlyString,
  displayDate,
  displayDateTime,
  displayWeekday,
  isDateOnly,
} from "@/lib/date";
import { getCurrentShift } from "@/services/shift.service";
import { manpowerMeta, transferStatusMeta } from "@/lib/labels";
import { cn, lineDisplayName } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { AdminDashboard } from "@/components/dashboard/admin-dashboard";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const currentShift = await getCurrentShift();
  const today = currentShift.release.today;
  const dateStr = params.date && isDateOnly(params.date) ? params.date : dateOnlyString(today);
  const date = new Date(`${dateStr}T00:00:00.000Z`);

  const [overview, pending] = await Promise.all([
    getWorkforceOverview(user, dateStr),
    listTransfers(user, { status: "PENDING", take: 4 }),
  ]);

  if (user.role === "ADMIN") {
    return (
      <AdminDashboard
        overview={overview}
        date={date}
        dateStr={dateStr}
        today={today}
        shiftMode={currentShift.mode}
        shiftLabel={currentShift.shift.label}
        releaseLabel={currentShift.shift.releaseLabel}
      />
    );
  }

  const kpis = [
    {
      label: "Tổng nhân sự",
      value: overview.totals.employees,
      hint: `${overview.lines.length} production line`,
      icon: Users,
    },
    {
      label: "Định biên",
      value: overview.totals.required,
      hint: "Theo cấu hình từng line",
      icon: Target,
    },
    {
      label: "Có mặt",
      value: overview.totals.present,
      hint: `${overview.lines.filter((line) => line.sessionStatus !== "COMPLETED").length} line chưa chốt`,
      icon: UserCheck,
    },
    {
      label: "Vắng / nghỉ",
      value: overview.totals.absent + overview.totals.leave,
      hint: `${overview.totals.absent} vắng · ${overview.totals.leave} nghỉ phép`,
      icon: UserX,
    },
    {
      label: "Đang hỗ trợ line khác",
      value: overview.totals.loanOut,
      hint: `${overview.totals.loanIn} người đang nhận hỗ trợ`,
      icon: ArrowLeftRight,
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex items-center overflow-hidden rounded-lg border border-border bg-surface">
            <Link
              href={`/dashboard?date=${dateOnlyString(addDays(date, -1))}`}
              className="flex size-10 items-center justify-center text-muted hover:bg-surface-hover hover:text-foreground"
              aria-label="Ngày trước"
            >
              <ChevronLeft className="size-4" />
            </Link>
            <div className="flex h-10 items-center gap-2 border-x border-border px-4">
              <CalendarDays className="size-4 text-muted" />
              <span className="text-sm font-medium text-foreground tnum">{displayDate(date)}</span>
              <span className="text-xs text-muted">{displayWeekday(date)}</span>
            </div>
            <Link
              href={`/dashboard?date=${dateOnlyString(addDays(date, 1))}`}
              className="flex size-10 items-center justify-center text-muted hover:bg-surface-hover hover:text-foreground"
              aria-label="Ngày sau"
            >
              <ChevronRight className="size-4" />
            </Link>
          </div>
          {dateStr !== dateOnlyString(today) ? (
            <Link
              href="/dashboard"
              className="text-sm font-medium text-primary hover:underline"
            >
              Về hôm nay
            </Link>
          ) : null}
          <span className="hidden text-xs text-muted sm:inline">
            Chỉ số liệu từ các phiên điểm danh đã chốt.
          </span>
        </div>

        <Link
          href="/attendance"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
        >
          <ClipboardCheck className="size-4" />
          Điểm danh
        </Link>
      </div>

      <div className="card grid grid-cols-2 gap-px overflow-hidden bg-border sm:grid-cols-3 xl:grid-cols-5">
        {kpis.map((kpi, index) => (
          <div
            key={kpi.label}
            className={cn("bg-surface p-4", index === kpis.length - 1 && "col-span-2 sm:col-span-1")}
          >
            <div className="flex items-center gap-1.5 text-xs text-muted">
              <kpi.icon className="size-3.5" />
              <span className="truncate">{kpi.label}</span>
            </div>
            <p className="mt-2 text-2xl font-semibold text-foreground tnum">{kpi.value}</p>
            <p className="mt-0.5 truncate text-xs text-muted">{kpi.hint}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Tình hình nhân lực theo line</h2>
              <p className="mt-0.5 text-xs text-muted">
                So sánh số người có mặt với định biên của từng line.
              </p>
            </div>
            <span className="text-xs text-muted">Điểm danh đã chốt ngày {displayDate(date)}</span>
          </div>

          <div className="divide-y divide-border md:hidden">
            {overview.lines.map((line) => {
              const canOpen = user.role === "ADMIN" || user.lineId === line.id;
              const meta = manpowerMeta[line.status];
              const completed = line.sessionStatus === "COMPLETED";
              return (
                <div key={line.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    {canOpen ? (
                      <Link
                        href={`/attendance?lineId=${line.id}&date=${dateStr}`}
                        className="text-sm font-medium text-foreground hover:text-primary hover:underline"
                      >
                        {line.code}
                      </Link>
                    ) : (
                      <span className="text-sm font-medium text-foreground">{line.code}</span>
                    )}
                    <p className="truncate text-xs text-muted">{lineDisplayName(line.name)}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-medium text-foreground tnum">
                      {completed ? `${line.present}/${line.requiredHeadcount}` : "—"}
                    </p>
                    <p className="text-xs text-muted">
                      {completed ? `${line.absent + line.leave} vắng` : "chưa chốt"}
                    </p>
                  </div>
                  <Badge className={cn("shrink-0", meta.badge)} dot={meta.dot}>
                    {line.status === "SHORTAGE"
                      ? `Thiếu ${Math.max(0, line.requiredHeadcount - line.present)}`
                      : meta.label}
                  </Badge>
                </div>
              );
            })}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[700px] border-collapse">
              <thead>
                <tr className="border-b border-border">
                  <th className="table-th">Production line</th>
                  <th className="table-th text-right">Nhân sự</th>
                  <th className="table-th text-right">Định biên</th>
                  <th className="table-th w-[220px]">Có mặt</th>
                  <th className="table-th text-right">Vắng</th>
                  <th className="table-th text-right">Đi / nhận hỗ trợ</th>
                  <th className="table-th">Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {overview.lines.map((line) => {
                  const canOpen = user.role === "ADMIN" || user.lineId === line.id;
                  const meta = manpowerMeta[line.status];
                  const barWidth =
                    line.requiredHeadcount > 0
                      ? Math.min(100, Math.round((line.present / line.requiredHeadcount) * 100))
                      : 100;
                  return (
                    <tr key={line.id} className="border-b border-border last:border-b-0 hover:bg-surface-hover">
                      <td className="table-td">
                        <div className="flex min-w-0 max-w-[220px] flex-col">
                          {canOpen ? (
                            <Link
                              href={`/attendance?lineId=${line.id}&date=${dateStr}`}
                              className="font-medium text-foreground hover:text-primary hover:underline"
                            >
                              {line.code}
                            </Link>
                          ) : (
                            <span className="font-medium text-foreground">{line.code}</span>
                          )}
                          <span className="truncate text-xs text-muted" title={`${line.name} · ${line.leaderName ?? "Chưa có Leader"}`}>
                            {lineDisplayName(line.name)}
                          </span>
                        </div>
                      </td>
                      <td className="table-td text-right tnum">{line.headcount}</td>
                      <td className="table-td text-right tnum">{line.requiredHeadcount}</td>
                      <td className="table-td">
                        <div className="flex items-center gap-2">
                          <span className="w-10 shrink-0 text-right text-sm font-medium tnum">
                            {line.sessionStatus === "COMPLETED" ? line.present : "—"}
                          </span>
                          <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-secondary">
                            <span
                              className={cn(
                                "block h-full rounded-full",
                                line.status === "SHORTAGE"
                                  ? "bg-danger"
                                  : line.status === "POTENTIAL_SURPLUS"
                                    ? "bg-warning"
                                    : "bg-success",
                              )}
                              style={{ width: `${line.sessionStatus === "COMPLETED" ? barWidth : 0}%` }}
                            />
                          </span>
                        </div>
                      </td>
                      <td className="table-td text-right tnum">
                        {line.sessionStatus === "COMPLETED" ? line.absent + line.leave : "—"}
                      </td>
                      <td className="table-td text-right tnum">
                        {line.loanOut > 0 ? <span className="text-warning">−{line.loanOut}</span> : <span className="text-muted">0</span>}
                        <span className="mx-1 text-border-strong">/</span>
                        {line.loanIn > 0 ? <span className="text-primary">+{line.loanIn}</span> : <span className="text-muted">0</span>}
                      </td>
                      <td className="table-td">
                        <Badge className={meta.badge} dot={meta.dot}>
                          {line.status === "SHORTAGE"
                            ? `Thiếu ${Math.max(0, line.requiredHeadcount - line.present)}`
                            : meta.label}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <div className="flex flex-col gap-4">
          <section className="card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground">Cần chú ý</h2>
              <Badge
                className={
                  overview.attention.length > 0
                    ? manpowerMeta.SHORTAGE.badge
                    : "border-border bg-secondary text-muted"
                }
              >
                {overview.attention.length}
              </Badge>
            </div>
            {overview.attention.length === 0 ? (
              <p className="mt-3 text-sm text-muted">
                Không có line nào thiếu người trong các phiên đã chốt.
              </p>
            ) : (
              <ul className="mt-3 flex flex-col gap-3">
                {overview.attention.slice(0, 4).map((line) => (
                  <li key={line.id} className="flex items-start gap-2.5">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-danger" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground">{line.code}</p>
                      <p className="text-xs text-muted">
                        Thiếu {line.requiredHeadcount - line.present} người · có mặt {line.present}/{line.requiredHeadcount}
                      </p>
                    </div>
                    <Link
                      href="/manpower?create=1"
                      className="shrink-0 text-xs font-medium text-primary hover:underline"
                    >
                      Mượn người
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground">Yêu cầu chờ duyệt</h2>
              <Link href="/manpower" className="text-xs font-medium text-primary hover:underline">
                Xem tất cả
              </Link>
            </div>
            {pending.length === 0 ? (
              <p className="mt-3 text-sm text-muted">Không có yêu cầu nào đang chờ.</p>
            ) : (
              <ul className="mt-3 divide-y divide-border">
                {pending.map((request) => (
                  <li key={request.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-center gap-1.5 text-sm">
                      <span className="font-medium text-foreground">{request.requestingLineCode}</span>
                      <ArrowRight className="size-3.5 text-muted" />
                      <span className="font-medium text-foreground">{request.providingLineCode}</span>
                      <span className="ml-auto text-xs text-muted tnum">
                        {request.items.length || request.requestedCount || 0} người
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      {request.requestedByName} · {displayDate(request.startDate)} – {displayDate(request.endDate)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground">Chốt điểm danh gần đây</h2>
            </div>
            {overview.recentSessions.length === 0 ? (
              <EmptyState
                icon={ClipboardCheck}
                title="Chưa có phiên nào được chốt"
                description="Mở Điểm danh để bắt đầu phiên đầu tiên."
                className="py-6"
              />
            ) : (
              <ul className="mt-3 divide-y divide-border">
                {overview.recentSessions.slice(0, 4).map((session) => (
                  <li key={session.id} className="flex items-center gap-2 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{session.lineName}</p>
                      <p className="text-xs text-muted">
                        {session.completedByName ?? "—"} · {session.present}/{session.total} có mặt
                      </p>
                    </div>
                    <span className="shrink-0 text-xs text-muted tnum">
                      {session.completedAt ? displayDateTime(session.completedAt) : "—"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
