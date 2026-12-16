"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Lock,
  Package,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import type { ManpowerPoolOverview, PoolEmployeeDTO, PoolLineDTO } from "@/types";
import { addDays, dateOnlyString, displayDate, displayWeekday, parseDateOnly } from "@/lib/date";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/empty-state";

const STATUS_COPY = {
  COLLECTING: {
    label: "Đang thu gom nhân lực dư",
    className: "border-warning/30 bg-warning-soft text-warning",
    description: "Các line còn dư chưa đưa đủ người; vẫn có thể phân bổ những nhân lực đã có trong danh sách.",
  },
  READY: {
    label: "Sẵn sàng phân bổ",
    className: "border-success/30 bg-success-soft text-success",
    description: "Tất cả line dư đã đưa đủ nhân lực. Leader được Admin chọn có thể chia về line thiếu.",
  },
  DONE: {
    label: "Đã phân bổ hết",
    className: "border-primary/30 bg-primary-soft text-primary",
    description: "Toàn bộ nhân lực trong danh sách hỗ trợ đã được chia về các line.",
  },
  NO_SURPLUS: {
    label: "Không có nhân lực dư",
    className: "border-border-strong bg-secondary text-muted",
    description: "Chưa có line nào có lượng Có mặt vượt định biên trong phiên điểm danh hiện tại.",
  },
} as const;

function skillLabel(skillName: string | null) {
  return skillName ?? "Chưa có skill";
}

function SkillChips({ skills }: { skills: PoolLineDTO["skills"] }) {
  if (skills.length === 0) {
    return <span className="text-xs text-muted">Chưa ghi nhận skill</span>;
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {skills.map((skill) => (
        <span
          key={skill.skillId ?? "none"}
          className="rounded-md bg-secondary px-1.5 py-0.5 text-[11px] text-muted"
        >
          {skill.name} ×{skill.count}
        </span>
      ))}
    </div>
  );
}

export function PoolClient({
  overview,
  date,
  role,
}: {
  overview: ManpowerPoolOverview;
  date: string;
  role: "ADMIN" | "LEADER";
}) {
  const router = useRouter();
  const [selected, setSelected] = React.useState<string[]>([]);
  const [pushing, setPushing] = React.useState(false);
  const [assigningId, setAssigningId] = React.useState<string | null>(null);
  const [returningId, setReturningId] = React.useState<string | null>(null);
  const [targets, setTargets] = React.useState<Record<string, string>>({});
  const [skillFilter, setSkillFilter] = React.useState("ALL");
  const [coordinatorId, setCoordinatorId] = React.useState(overview.coordinator?.id ?? "");
  const [savingCoordinator, setSavingCoordinator] = React.useState(false);

  const statusCopy = STATUS_COPY[overview.status];
  const isOpen = overview.isOpen;
  const dateState = overview.dateState;
  const myLine = overview.myLine;
  const remaining = myLine?.remainingToPush ?? 0;
  const selectedIds = selected.filter((id) =>
    overview.candidates.some((candidate) => candidate.employeeId === id),
  );
  const available = overview.pool.filter((entry) => entry.status === "POOLED");
  const targetLines = overview.lines.filter((line) => line.shortage > 0);
  const missingLines = overview.lines.filter(
    (line) => line.surplus > 0 && line.remainingToPush > 0,
  );
  const skillOptions = new Map<string, string>();
  for (const entry of available) {
    skillOptions.set(entry.skillId ?? "none", skillLabel(entry.skillName));
  }
  const filteredAvailable = available.filter(
    (entry) => skillFilter === "ALL" || (entry.skillId ?? "none") === skillFilter,
  );

  React.useEffect(() => {
    setCoordinatorId(overview.coordinator?.id ?? "");
  }, [overview.coordinator?.id]);

  React.useEffect(() => {
    setSelected([]);
    setTargets({});
    setSkillFilter("ALL");
  }, [date]);

  React.useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [router]);

  function goTo(nextDate: Date) {
    router.push(`/support?date=${dateOnlyString(nextDate)}`);
  }

  function toggle(employeeId: string) {
    setSelected((current) => {
      if (current.includes(employeeId)) return current.filter((id) => id !== employeeId);
      if (current.length >= remaining) return current;
      return [...current, employeeId];
    });
  }

  async function push() {
    if (!myLine || selectedIds.length === 0 || pushing || !isOpen) return;
    setPushing(true);
    try {
      const response = await fetch("/api/pool/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, employeeIds: selectedIds }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không đưa được nhân lực vào hỗ trợ.");
      toast.success(`Đã đưa ${selectedIds.length} người lên danh sách hỗ trợ.`);
      setSelected([]);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không đưa được nhân lực vào hỗ trợ.");
    } finally {
      setPushing(false);
    }
  }

  async function assign(entry: PoolEmployeeDTO) {
    const targetLineId = targets[entry.id] ?? entry.targetLineId ?? "";
    if (!targetLineId || assigningId || !isOpen) return;
    if (entry.status === "ASSIGNED" && targetLineId === entry.targetLineId) return;
    setAssigningId(entry.id);
    try {
      const response = await fetch("/api/pool/assign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, entryId: entry.id, targetLineId }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không phân bổ được nhân lực.");
      const target = overview.lines.find((line) => line.id === targetLineId);
      toast.success(
        entry.status === "ASSIGNED"
          ? `Đã chuyển ${entry.fullName} sang ${target?.code ?? "line đích"}.`
          : `Đã chia ${entry.fullName} về ${target?.code ?? "line đích"}.`,
      );
      setTargets((current) => {
        const next = { ...current };
        delete next[entry.id];
        return next;
      });
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không phân bổ được nhân lực.");
    } finally {
      setAssigningId(null);
    }
  }

  async function returnEntry(entry: PoolEmployeeDTO) {
    if (returningId || !isOpen) return;
    setReturningId(entry.id);
    try {
      const response = await fetch("/api/pool/return", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, entryId: entry.id }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không trả được nhân lực về line gốc.");
      toast.success(`Đã trả ${entry.fullName} về ${entry.sourceLineCode}.`);
      setTargets((current) => {
        const next = { ...current };
        delete next[entry.id];
        return next;
      });
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không trả được nhân lực về line gốc.");
    } finally {
      setReturningId(null);
    }
  }

  function renderPoolActions(entry: PoolEmployeeDTO) {
    const canCoordinate = overview.isCoordinator && isOpen;
    const canReturn =
      isOpen &&
      (overview.isCoordinator ||
        role === "ADMIN" ||
        (role === "LEADER" && myLine?.id === entry.sourceLineId));
    if (!canCoordinate && !canReturn) return null;

    const currentTarget = entry.targetLineId
      ? overview.lines.find((line) => line.id === entry.targetLineId) ?? null
      : null;
    const selectableTargets =
      currentTarget && !targetLines.some((line) => line.id === currentTarget.id)
        ? [...targetLines, currentTarget]
        : targetLines;
    const selectedTarget = targets[entry.id] ?? entry.targetLineId ?? "";
    const busy = assigningId !== null || returningId !== null;

    return (
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        {canCoordinate ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <Select
              aria-label={`Chọn line đích cho ${entry.fullName}`}
              value={selectedTarget}
              onChange={(event) =>
                setTargets((current) => ({
                  ...current,
                  [entry.id]: event.target.value,
                }))
              }
              className="h-10 w-full sm:h-8 sm:w-40"
            >
              <option value="">Chọn line đích…</option>
              {selectableTargets.map((line) => (
                <option key={line.id} value={line.id}>
                  {line.code} · thiếu {line.shortage}
                </option>
              ))}
            </Select>
            <Button
              variant="primary"
              size="sm"
              className="h-10 sm:h-8"
              onClick={() => void assign(entry)}
              disabled={
                !selectedTarget ||
                selectedTarget === (entry.targetLineId ?? "") ||
                busy
              }
            >
              {assigningId === entry.id ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : null}
              {entry.status === "ASSIGNED" ? "Chuyển" : "Phân bổ"}
            </Button>
          </div>
        ) : null}
        {canReturn ? (
          <Button
            variant="outline"
            size="sm"
            className="h-10 sm:h-8"
            onClick={() => void returnEntry(entry)}
            disabled={busy}
          >
            {returningId === entry.id ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : null}
            {role === "LEADER" && myLine?.id === entry.sourceLineId
              ? "Thu hồi"
              : "Trả về line gốc"}
          </Button>
        ) : null}
      </div>
    );
  }

  async function saveCoordinator() {
    if (!coordinatorId || savingCoordinator) return;
    setSavingCoordinator(true);
    try {
      const response = await fetch("/api/pool/coordinator", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: coordinatorId }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không lưu được người phân bổ.");
      toast.success("Đã chọn Leader phân bổ nhân lực.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không lưu được người phân bổ.");
    } finally {
      setSavingCoordinator(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="card p-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex size-9 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <Package className="size-4" />
              </span>
              <div>
                <h1 className="text-lg font-semibold text-foreground">Nhân lực hỗ trợ</h1>
                <p className="mt-0.5 text-xs text-muted">
                  Số liệu cập nhật theo điểm danh hiện tại; line dư đưa người vào hỗ trợ, Leader phân bổ chia về line thiếu; có thể trả hoặc chuyển lại bất cứ lúc nào trong ca làm việc.
                </p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
              <Badge className={statusCopy.className} dot>
                {statusCopy.label}
              </Badge>
              <span>{statusCopy.description}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Ngày trước"
                onClick={() => goTo(addDays(parseDateOnly(date), -1))}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <span className="min-w-40 text-center text-sm font-semibold text-foreground tnum">
                {displayWeekday(parseDateOnly(date))} · {displayDate(parseDateOnly(date))}
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Ngày sau"
                onClick={() => goTo(addDays(parseDateOnly(date), 1))}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
            {!overview.isToday ? (
              <Button variant="outline" onClick={() => router.push("/support")}>
                Ngày hiện tại
              </Button>
            ) : null}
            <Link
              href="/manpower"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground hover:bg-surface-hover"
            >
              <ArrowLeftRight className="size-3.5" />
              Điều phối
            </Link>
          </div>
        </div>
      </section>

      {dateState !== "OPEN" ? (
        <section className="rounded-xl border border-border bg-surface px-4 py-3 text-sm text-muted">
          <div className="flex items-start gap-2">
            <Lock className="mt-0.5 size-4 shrink-0" />
            <p>
              {dateState === "FUTURE"
                ? "Chưa tới ngày — chỉ xem trước. Nhân lực hỗ trợ chỉ được đưa lên và phân bổ trong ca làm việc hiện tại."
                : dateState === "ENDED"
                  ? "Đã hết ca làm hôm nay — nhân lực đã tự trở về line gốc, chỉ xem lịch sử. Không thể đưa lên hoặc phân bổ thêm."
                  : "Đã hết ngày — nhân lực đã tự trở về line gốc, chỉ xem lịch sử. Không thể đưa lên hoặc phân bổ thêm."}
            </p>
          </div>
        </section>
      ) : null}

      {role === "ADMIN" && isOpen ? (
        <section className="card p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-foreground">
                Leader được chọn phân bổ
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Admin chọn 1 Leader có quyền phân bổ/chuyển nhân lực. Leader line gốc có thể thu hồi nhân lực của line mình.
              </p>
            </div>
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <Select
                aria-label="Chọn Leader phân bổ"
                value={coordinatorId}
                onChange={(event) => setCoordinatorId(event.target.value)}
                className="min-w-56"
              >
                <option value="">— Chưa chọn —</option>
                {overview.leaders.map((leader) => (
                  <option key={leader.id} value={leader.id}>
                    {leader.fullName}
                    {leader.lineCode ? ` · ${leader.lineCode}` : ""}
                  </option>
                ))}
              </Select>
              <Button
                variant="primary"
                onClick={() => void saveCoordinator()}
                disabled={!coordinatorId || savingCoordinator}
              >
                {savingCoordinator ? <Loader2 className="size-4 animate-spin" /> : null}
                Lưu
              </Button>
            </div>
          </div>
          {overview.coordinator ? (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-primary-soft px-2.5 py-1.5 text-xs text-primary">
              <UserCheck className="size-3.5" />
              Người phân bổ hiện tại: <strong>{overview.coordinator.fullName}</strong>
              {overview.coordinator.lineCode ? ` · ${overview.coordinator.lineCode}` : ""}
            </p>
          ) : (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-warning-soft px-2.5 py-1.5 text-xs text-warning">
              <AlertTriangle className="size-3.5" />
              Chưa chọn Leader phân bổ. Danh sách hỗ trợ sẽ chưa thể chia nhân lực.
            </p>
          )}
        </section>
      ) : null}

      {isOpen && overview.status === "COLLECTING" ? (
        <section className="rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-medium">Còn line dư chưa đưa đủ nhân lực:</p>
              <p className="mt-0.5 text-xs">
                Những nhân lực đã có trong danh sách vẫn có thể được phân bổ ngay.
              </p>
              <ul className="mt-1 space-y-1 text-xs">
                {missingLines.map((line) => (
                  <li key={line.id}>
                    {line.code} · {line.name}: còn <strong>{line.remainingToPush}</strong> /{" "}
                    {line.surplus} người
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      ) : null}

      {isOpen && overview.ready && overview.coordinator ? (
        <section className="rounded-xl border border-success/30 bg-success-soft px-4 py-3 text-sm text-success">
          <div className="flex items-start gap-2">
            <Check className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-medium">
                Danh sách hỗ trợ đã đủ {overview.totalPushed} nhân lực dư — sẵn sàng phân bổ.
              </p>
              <p className="mt-0.5 text-xs">
                Người phân bổ: <strong>{overview.coordinator.fullName}</strong>. Còn{" "}
                {overview.availableCount} người chờ chia; tổng thiếu hiện tại{" "}
                {overview.totalShortage} người.
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {isOpen && !overview.coordinator && overview.status !== "NO_SURPLUS" ? (
        <section className="rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <p>Admin chưa chọn Leader phân bổ. Liên hệ Admin để chọn người trước khi danh sách hỗ trợ mở.</p>
          </div>
        </section>
      ) : null}

      {myLine && role === "LEADER" ? (
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Line của bạn · {myLine.code}
              </h2>
              <p className="mt-0.5 text-xs text-muted">{myLine.name}</p>
            </div>
            <Badge
              className={
                myLine.sessionStatus === "COMPLETED"
                  ? "border-success/30 bg-success-soft text-success"
                  : "border-warning/30 bg-warning-soft text-warning"
              }
              dot
            >
              {myLine.sessionStatus === "COMPLETED"
                ? "Đã chốt điểm danh"
                : myLine.sessionStatus === "DRAFT"
                  ? "Chưa chốt điểm danh"
                  : "Chưa có phiên"}
            </Badge>
          </div>

          <div className="grid grid-cols-2 gap-2 border-b border-border p-4 sm:grid-cols-5">
            <Metric label="Có mặt" value={myLine.present} />
            <Metric label="Định biên" value={myLine.requiredHeadcount} />
            <Metric label="Dư" value={myLine.surplus} tone={myLine.surplus > 0 ? "success" : "default"} />
            <Metric label="Đã đưa vào hỗ trợ" value={myLine.pushed} />
            <Metric
              label="Còn phải đưa"
              value={myLine.remainingToPush}
              tone={myLine.remainingToPush > 0 ? "warning" : "default"}
            />
          </div>

          {myLine.sessionStatus === null ? (
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-muted">
              <span>Line chưa có phiên điểm danh. Mở Điểm danh để bắt đầu.</span>
              <Link
                href={`/attendance?date=${date}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-white hover:opacity-90"
              >
                Mở điểm danh
                <ArrowRight className="size-3.5" />
              </Link>
            </div>
          ) : myLine.surplus === 0 ? (
            <div className="p-4 text-sm text-muted">
              Line của bạn không có nhân lực dư theo điểm danh hiện tại.
            </div>
          ) : !isOpen ? (
            <div className="p-4 text-sm text-muted">
              {dateState === "FUTURE"
                ? "Chưa tới ngày — chưa thể đưa nhân lực vào danh sách hỗ trợ."
                : dateState === "ENDED"
                  ? "Đã hết ca làm hôm nay — nhân lực đã trở về line gốc; không thể đưa thêm vào danh sách hỗ trợ."
                  : "Ngày này đã kết thúc — nhân lực đã trở về line gốc; không thể đưa thêm vào danh sách hỗ trợ."}
            </div>
          ) : myLine.remainingToPush === 0 ? (
            <div className="flex items-center gap-2 p-4 text-sm text-success">
              <Check className="size-4" />
              Đã đưa đủ {myLine.surplus} người lên danh sách hỗ trợ theo điểm danh hiện tại.
            </div>
          ) : (
            <div className="p-4">
              {myLine.sessionStatus === "DRAFT" ? (
                <p className="mb-3 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
                  Điểm danh chưa chốt — số liệu và danh sách hỗ trợ tự cập nhật khi điểm danh được lưu hoặc chốt.
                </p>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Chọn người cụ thể đưa vào hỗ trợ
                  </h3>
                  <p className="mt-0.5 text-xs text-muted">
                    Chỉ chọn người đang Có mặt; chọn tối đa {remaining} người còn lại.
                  </p>
                </div>
                <Button
                  variant="primary"
                  onClick={() => void push()}
                  disabled={selectedIds.length === 0 || pushing}
                >
                  {pushing ? <Loader2 className="size-4 animate-spin" /> : <Package className="size-4" />}
                  Đưa vào hỗ trợ ({selectedIds.length})
                </Button>
              </div>

              {overview.candidates.length === 0 ? (
                <p className="mt-3 text-sm text-muted">Không còn nhân viên Có mặt nào để chọn.</p>
              ) : (
                <div className="mt-3 divide-y divide-border rounded-lg border border-border">
                  {overview.candidates.map((candidate) => {
                    const checked = selectedIds.includes(candidate.employeeId);
                    const atLimit = selectedIds.length >= remaining && !checked;
                    return (
                      <label
                        key={candidate.employeeId}
                        className={`flex items-center gap-3 px-3 py-2.5 text-sm ${
                          atLimit ? "cursor-not-allowed opacity-55" : "cursor-pointer hover:bg-surface-hover"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggle(candidate.employeeId)}
                          disabled={atLimit || pushing}
                          className="size-4 accent-[#0E4D64]"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium text-foreground">{candidate.fullName}</span>
                          <span className="block text-xs text-muted tnum">
                            {candidate.employeeCode} · {skillLabel(candidate.skillName)}
                          </span>
                        </span>
                        {checked ? <Check className="size-4 shrink-0 text-primary" /> : null}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      ) : null}

      {isOpen && role === "LEADER" && !overview.isCoordinator ? (
        <section className="rounded-xl border border-border bg-surface px-4 py-3 text-sm text-muted">
          <div className="flex items-start gap-2">
            <Lock className="mt-0.5 size-4 shrink-0" />
            <p>
              Chỉ Leader được Admin chọn mới có thao tác phân bổ/chuyển line; Leader line gốc có thể
              thu hồi nhân lực của line mình. Người đang được chọn:{" "}
              <strong className="text-foreground">
                {overview.coordinator?.fullName ?? "chưa có"}
              </strong>
              .
            </p>
          </div>
        </section>
      ) : null}

      {overview.canAllocate ? (
        <section className="card overflow-hidden">
          <div className="border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold text-foreground">Phân bổ về line còn thiếu</h2>
            <p className="mt-0.5 text-xs text-muted">
              Dựa trên số người còn thiếu của từng line và skill của nhân viên. Có thể phân bổ ngay khi
              có nhân lực trong danh sách; chuyển lại hoặc trả về line gốc bất cứ lúc nào trong ca làm việc.
            </p>
          </div>

          <div className="border-b border-border p-4">
            <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">
              Line còn thiếu ({targetLines.length})
            </h3>
            {targetLines.length === 0 ? (
              <p className="mt-2 text-sm text-muted">Hiện không còn line nào thiếu định biên.</p>
            ) : (
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {targetLines.map((line) => (
                  <div key={line.id} className="rounded-lg border border-border p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-foreground">
                          {line.code} · {line.name}
                        </p>
                        <p className="mt-0.5 text-xs text-muted tnum">
                          Có mặt {line.effectivePresent}/{line.requiredHeadcount}
                        </p>
                      </div>
                      <Badge className="border-danger/30 bg-danger-soft text-danger">
                        Thiếu {line.shortage}
                      </Badge>
                    </div>
                    <div className="mt-2">
                      <p className="mb-1 text-[11px] text-muted">Skill đang có</p>
                      <SkillChips skills={line.skills} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">
                  Nhân lực chờ phân bổ ({available.length})
                </h3>
                <p className="mt-0.5 text-xs text-muted">
                  Chọn line đích cho từng người; ưu tiên skill phù hợp với line đích.
                </p>
              </div>
              <Select
                aria-label="Lọc theo skill"
                value={skillFilter}
                onChange={(event) => setSkillFilter(event.target.value)}
                className="h-9 w-48"
              >
                <option value="ALL">Tất cả skill</option>
                {[...skillOptions.entries()].map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>

            {filteredAvailable.length === 0 ? (
              <EmptyState
                icon={Package}
                title="Không có nhân lực chờ phân bổ"
                description="Toàn bộ nhân lực trong danh sách hỗ trợ đã được chia hoặc bị lọc theo skill."
              />
            ) : (
              <div className="mt-3 divide-y divide-border rounded-lg border border-border">
                {filteredAvailable.map((entry) => {
                  const targetLineId = targets[entry.id] ?? "";
                  const eligibleTargets = targetLines.filter((line) => line.shortage > 0);
                  return (
                    <div
                      key={entry.id}
                      className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-foreground">{entry.fullName}</p>
                        <p className="text-xs text-muted tnum">
                          {entry.employeeCode} · {skillLabel(entry.skillName)} · từ {entry.sourceLineCode}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Select
                          aria-label={`Chọn line đích cho ${entry.fullName}`}
                          value={targetLineId}
                          onChange={(event) =>
                            setTargets((current) => ({
                              ...current,
                              [entry.id]: event.target.value,
                            }))
                          }
                          className="h-9 w-56"
                        >
                          <option value="">Chọn line đích…</option>
                          {eligibleTargets.map((line) => (
                            <option key={line.id} value={line.id}>
                              {line.code} · thiếu {line.shortage}
                            </option>
                          ))}
                        </Select>
                        <Button
                          variant="primary"
                          onClick={() => void assign(entry)}
                          disabled={!targetLineId || assigningId !== null}
                        >
                          {assigningId === entry.id ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <ArrowRight className="size-4" />
                          )}
                          Phân bổ
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      ) : null}

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Danh sách hỗ trợ trong ca ({overview.pool.length})
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Người đã đưa vào hỗ trợ và đích đến hiện tại. Nhân lực chỉ điều chuyển trong ca làm việc.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted">
            <Badge className="border-warning/30 bg-warning-soft text-warning">
              Chờ phân bổ {overview.availableCount}
            </Badge>
            <Badge className="border-success/30 bg-success-soft text-success">
              Đã phân bổ {overview.pool.length - overview.availableCount}
            </Badge>
          </div>
        </div>

        {overview.pool.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Chưa có nhân lực hỗ trợ"
            description="Khi line dư đưa người lên hoặc điểm danh thay đổi, nhân lực sẽ tự cập nhật tại đây."
          />
        ) : (
          <>
            <div className="divide-y divide-border md:hidden">
              {overview.pool.map((entry) => (
                <div key={entry.id} className="flex flex-col gap-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-foreground">{entry.fullName}</p>
                      <p className="text-xs text-muted tnum">
                        {entry.employeeCode} · {skillLabel(entry.skillName)}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        {entry.sourceLineCode} · {entry.sourceLineName}
                      </p>
                    </div>
                    {entry.status === "ASSIGNED" ? (
                      <Badge className="border-success/30 bg-success-soft text-success" dot>
                        Về {entry.targetLineCode ?? "line đích"}
                      </Badge>
                    ) : (
                      <Badge className="border-warning/30 bg-warning-soft text-warning" dot>
                        Chờ phân bổ
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted">
                    {entry.assignedByName
                      ? `Người đưa / phân bổ: ${entry.pooledByName ?? "—"} → ${entry.assignedByName}`
                      : `Người đưa: ${entry.pooledByName ?? "—"}`}
                  </p>
                  {renderPoolActions(entry)}
                </div>
              ))}
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[1080px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[11px] font-medium tracking-wide text-muted uppercase">
                  <th className="px-4 py-2.5">Nhân viên</th>
                  <th className="px-3 py-2.5">Skill</th>
                  <th className="px-3 py-2.5">Từ line</th>
                  <th className="px-3 py-2.5">Trạng thái</th>
                  <th className="px-3 py-2.5">Người đưa / phân bổ</th>
                  <th className="px-3 py-2.5">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {overview.pool.map((entry) => (
                  <tr key={entry.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-foreground">{entry.fullName}</p>
                      <p className="text-xs text-muted tnum">{entry.employeeCode}</p>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-muted">
                      {skillLabel(entry.skillName)}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-muted">
                      {entry.sourceLineCode} · {entry.sourceLineName}
                    </td>
                    <td className="px-3 py-2.5">
                      {entry.status === "ASSIGNED" ? (
                        <Badge className="border-success/30 bg-success-soft text-success" dot>
                          Về {entry.targetLineCode ?? "line đích"}
                        </Badge>
                      ) : (
                        <Badge className="border-warning/30 bg-warning-soft text-warning" dot>
                          Chờ phân bổ
                        </Badge>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-muted">
                      {entry.assignedByName ? (
                        <span>
                          {entry.pooledByName ?? "—"} → {entry.assignedByName}
                        </span>
                      ) : (
                        <span>{entry.pooledByName ?? "—"}</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      {renderPoolActions(entry) ?? (
                        <span className="text-xs text-muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function Metric({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: number;
  tone?: "default" | "success" | "warning";
}) {
  const toneClass =
    tone === "success"
      ? "text-success"
      : tone === "warning"
        ? "text-warning"
        : "text-foreground";
  return (
    <div className="rounded-lg border border-border px-3 py-2">
      <p className="text-[11px] text-muted">{label}</p>
      <p className={`mt-1 text-xl font-semibold tnum ${toneClass}`}>{value}</p>
    </div>
  );
}
