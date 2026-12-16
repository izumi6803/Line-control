"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Check,
  Loader2,
  Package,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import type { LineOption, TransferRequestDTO } from "@/types";
import type { TransferStatus } from "@/lib/labels";
import { transferItemStatusMeta, transferStatusMeta } from "@/lib/labels";
import { dateOnlyString, displayDate, todayDateOnly } from "@/lib/date";
import { cn, lineDisplayName } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Label, Select, Textarea } from "@/components/ui/form";

type FilterStatus = "ALL" | TransferStatus;
type AvailableEmployee = {
  id: string;
  employeeCode: string;
  fullName: string;
  status: string;
  available: boolean;
};

const FILTERS: [FilterStatus, string][] = [
  ["ALL", "Tất cả"],
  ["PENDING", "Chờ duyệt"],
  ["APPROVED", "Đã duyệt"],
  ["COMPLETED", "Hoàn tất"],
  ["REJECTED", "Từ chối"],
  ["CANCELLED", "Đã huỷ"],
];

export function ManpowerClient({
  requests,
  lines,
  isAdmin,
  myLineId,
}: {
  requests: TransferRequestDTO[];
  lines: LineOption[];
  isAdmin: boolean;
  myLineId: string | null;
}) {
  const router = useRouter();
  const [filter, setFilter] = React.useState<FilterStatus>("ALL");
  const [detail, setDetail] = React.useState<TransferRequestDTO | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const defaults = React.useMemo(() => {
    const requesting = myLineId ?? lines[0]?.id ?? "";
    const providing = lines.find((line) => line.id !== requesting)?.id ?? "";
    return {
      requestingLineId: requesting,
      providingLineId: providing,
      mode: "COUNT" as "COUNT" | "SPECIFIC",
      requestedCount: 1,
      employeeIds: [] as string[],
      startDate: dateOnlyString(todayDateOnly()),
      endDate: dateOnlyString(todayDateOnly()),
      reason: "",
      note: "",
    };
  }, [lines, myLineId]);

  const [form, setForm] = React.useState(defaults);
  const [createBusy, setCreateBusy] = React.useState(false);
  const [available, setAvailable] = React.useState<AvailableEmployee[]>([]);
  const [availableLoading, setAvailableLoading] = React.useState(false);
  const [approveIds, setApproveIds] = React.useState<string[]>([]);
  const [detailError, setDetailError] = React.useState<string | null>(null);
  const [actionNote, setActionNote] = React.useState("");
  const [actionBusy, setActionBusy] = React.useState(false);

  const counts = React.useMemo(() => {
    const map: Record<string, number> = { ALL: requests.length };
    for (const request of requests) {
      map[request.status] = (map[request.status] ?? 0) + 1;
    }
    return map;
  }, [requests]);

  const visible = requests.filter((request) => filter === "ALL" || request.status === filter);

  function openCreate() {
    setForm(defaults);
    setAvailable([]);
    setError(null);
    setCreateOpen(true);
  }

  React.useEffect(() => {
    if (!createOpen) return;
    setForm(defaults);
  }, [createOpen, defaults]);

  React.useEffect(() => {
    if (!createOpen || form.mode !== "SPECIFIC" || !form.providingLineId) return;
    let cancelled = false;
    setAvailableLoading(true);
    fetch(
      `/api/transfers/available?lineId=${form.providingLineId}&start=${form.startDate}&end=${form.endDate}`,
    )
      .then(async (response) => {
        const payload = (await response.json()) as { data?: AvailableEmployee[]; error?: string };
        if (!response.ok) throw new Error(payload.error ?? "Không tải được danh sách nhân viên.");
        if (!cancelled) setAvailable(payload.data ?? []);
      })
      .catch((cause) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "Không tải được danh sách.");
      })
      .finally(() => {
        if (!cancelled) setAvailableLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [createOpen, form.mode, form.providingLineId, form.startDate, form.endDate]);

  React.useEffect(() => {
    if (!detail) return;
    setApproveIds([]);
    setActionNote("");
    setDetailError(null);
    const canApprove =
      (isAdmin || detail.providingLineId === myLineId) && detail.status === "PENDING";
    if (canApprove && detail.items.length === 0) {
      let cancelled = false;
      setAvailableLoading(true);
      fetch(
        `/api/transfers/available?lineId=${detail.providingLineId}&start=${dateOnlyString(detail.startDate)}&end=${dateOnlyString(detail.endDate)}`,
      )
        .then(async (response) => {
          const payload = (await response.json()) as { data?: AvailableEmployee[]; error?: string };
          if (!response.ok) throw new Error(payload.error ?? "Không tải được danh sách.");
          if (!cancelled) setAvailable(payload.data ?? []);
        })
        .catch((cause) => {
          if (!cancelled) setDetailError(cause instanceof Error ? cause.message : "Không tải được danh sách.");
        })
        .finally(() => {
          if (!cancelled) setAvailableLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }
    setAvailable([]);
  }, [detail, isAdmin, myLineId]);

  async function submitCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (createBusy) return;
    setError(null);

    if (!form.requestingLineId) return setError("Chưa chọn line cần hỗ trợ.");
    if (!form.providingLineId) return setError("Chưa chọn line cung cấp.");
    if (form.requestingLineId === form.providingLineId) {
      return setError("Line cung cấp phải khác line cần hỗ trợ.");
    }
    if (!form.reason.trim() || form.reason.trim().length < 5) {
      return setError("Nhập lý do cần hỗ trợ (ít nhất 5 ký tự).");
    }
    if (form.endDate !== form.startDate) {
      return setError("Điều chuyển chỉ trong một ngày; hết ca sẽ tự trả về line gốc.");
    }
    if (form.mode === "COUNT" && form.requestedCount < 1) {
      return setError("Số lượng cần mượn phải từ 1 người.");
    }
    if (form.mode === "SPECIFIC" && form.employeeIds.length === 0) {
      return setError("Chọn ít nhất một nhân viên cụ thể.");
    }

    setCreateBusy(true);
    try {
      const response = await fetch("/api/transfers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestingLineId: form.requestingLineId,
          providingLineId: form.providingLineId,
          mode: form.mode,
          requestedCount: form.mode === "COUNT" ? form.requestedCount : undefined,
          employeeIds: form.mode === "SPECIFIC" ? form.employeeIds : [],
          startDate: form.startDate,
          endDate: form.endDate,
          reason: form.reason,
          note: form.note,
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không tạo được yêu cầu.");

      toast.success("Đã gửi yêu cầu tới Leader line cung cấp.");
      setCreateOpen(false);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không tạo được yêu cầu.");
    } finally {
      setCreateBusy(false);
    }
  }

  async function runAction(action: "approve" | "reject" | "cancel" | "complete") {
    if (!detail || actionBusy) return;
    setDetailError(null);

    if (action === "approve" && detail.items.length === 0) {
      if (approveIds.length === 0) return setDetailError("Chọn nhân viên để duyệt.");
      if (detail.requestedCount && approveIds.length !== detail.requestedCount) {
        return setDetailError(`Cần chọn đúng ${detail.requestedCount} nhân viên.`);
      }
    }

    if (action === "cancel" && !window.confirm("Huỷ yêu cầu này? Nhân viên đã điều chuyển sẽ được trả về line.")) {
      return;
    }

    setActionBusy(true);
    try {
      const response = await fetch(`/api/transfers/${detail.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          note: actionNote,
          ...(action === "approve" && detail.items.length === 0 ? { employeeIds: approveIds } : {}),
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không thực hiện được thao tác.");

      toast.success(
        action === "approve"
          ? "Đã duyệt yêu cầu."
          : action === "reject"
            ? "Đã từ chối yêu cầu."
            : action === "cancel"
              ? "Đã huỷ yêu cầu."
              : "Đã hoàn tất điều chuyển.",
      );
      setDetail(null);
      router.refresh();
    } catch (cause) {
      setDetailError(cause instanceof Error ? cause.message : "Không thực hiện được thao tác.");
    } finally {
      setActionBusy(false);
    }
  }

  const canApprove = (request: TransferRequestDTO) =>
    (isAdmin || request.providingLineId === myLineId) && request.status === "PENDING";
  const canComplete = (request: TransferRequestDTO) =>
    (isAdmin || request.providingLineId === myLineId) && request.status === "APPROVED";
  const canCancel = (request: TransferRequestDTO) =>
    (isAdmin || request.requestingLineId === myLineId) &&
    (request.status === "PENDING" || request.status === "APPROVED");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-surface p-1">
          {FILTERS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              aria-pressed={filter === value}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                filter === value
                  ? "bg-secondary text-foreground"
                  : "text-muted hover:bg-item-hover hover:text-foreground",
              )}
            >
              {label}
              <span className="tabular-nums opacity-70">{counts[value] ?? 0}</span>
            </button>
          ))}
        </div>
        <Link
          href="/support"
          className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground hover:bg-surface-hover"
        >
          <Package className="size-4" />
          Nhân lực hỗ trợ
        </Link>
        <Button variant="primary" onClick={openCreate} disabled={lines.length < 2}>
          <Plus className="size-4" />
          Tạo yêu cầu
        </Button>
      </div>

      {visible.length === 0 ? (
        <section className="card">
          <EmptyState
            icon={ArrowLeftRight}
            title="Chưa có yêu cầu điều phối"
            description="Khi một line thiếu người, gửi yêu cầu mượn nhân sự tới line đang dư."
            action={
              <Button variant="outline" onClick={openCreate} disabled={lines.length < 2}>
                <Plus className="size-4" />
                Tạo yêu cầu đầu tiên
              </Button>
            }
          />
        </section>
      ) : (
        <div className="flex flex-col gap-2">
          {visible.map((request) => {
            const statusMeta = transferStatusMeta[request.status];
            const people = request.items.length || request.requestedCount || 0;
            const outgoing = request.requestingLineId === myLineId;
            const incoming = request.providingLineId === myLineId;
            return (
              <button
                key={request.id}
                type="button"
                onClick={() => setDetail(request)}
                className="card w-full p-4 text-left transition-colors hover:bg-surface-hover"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-foreground">{request.requestingLineCode}</span>
                  <ArrowRight className="size-3.5 text-muted" />
                  <span className="text-sm font-semibold text-foreground">{request.providingLineCode}</span>
                  <span className="text-xs text-muted">{people} người</span>
                  {outgoing ? (
                    <Badge className="border-primary/15 bg-primary-soft text-primary">Line của tôi cần</Badge>
                  ) : incoming ? (
                    <Badge className="border-warning/20 bg-warning-soft text-warning">Line của tôi cung cấp</Badge>
                  ) : null}
                  <span className="ml-auto">
                    <Badge className={statusMeta.badge} dot={statusMeta.dot}>
                      {statusMeta.label}
                    </Badge>
                  </span>
                </div>

                <p className="mt-2 line-clamp-2 text-sm text-pretty text-muted">{request.reason}</p>

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                  <span>
                    {displayDate(request.startDate) === displayDate(request.endDate)
                      ? displayDate(request.startDate)
                      : `${displayDate(request.startDate)} – ${displayDate(request.endDate)}`}
                  </span>
                  <span>Yêu cầu bởi {request.requestedByName}</span>
                  {request.items.length > 0 ? (
                    <span>{request.items.length} nhân viên đã chọn</span>
                  ) : (
                    <span>Chưa chọn nhân viên cụ thể</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      <Dialog
        open={createOpen}
        onClose={() => (createBusy ? undefined : setCreateOpen(false))}
        title="Tạo yêu cầu mượn nhân sự"
        description="Leader line cung cấp sẽ nhận thông báo và quyết định duyệt hoặc từ chối."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={createBusy}>
              Huỷ
            </Button>
            <Button variant="primary" form="transfer-form" type="submit" disabled={createBusy}>
              {createBusy ? <Loader2 className="size-4 animate-spin" /> : null}
              Gửi yêu cầu
            </Button>
          </>
        }
      >
        <form id="transfer-form" onSubmit={submitCreate} className="flex flex-col gap-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Line cần hỗ trợ" htmlFor="req-line">
              <Select
                id="req-line"
                value={form.requestingLineId}
                onChange={(event) => {
                  const requestingLineId = event.target.value;
                  setForm((current) => ({
                    ...current,
                    requestingLineId,
                    providingLineId:
                      current.providingLineId === requestingLineId
                        ? lines.find((line) => line.id !== requestingLineId)?.id ?? ""
                        : current.providingLineId,
                  }));
                }}
                disabled={createBusy || !isAdmin}
              >
                {isAdmin
                  ? lines.map((line) => (
                      <option key={line.id} value={line.id}>
                        {line.code} · {lineDisplayName(line.name)}
                      </option>
                    ))
                  : lines
                      .filter((line) => line.id === myLineId)
                      .map((line) => (
                        <option key={line.id} value={line.id}>
                          {line.code} · {lineDisplayName(line.name)}
                        </option>
                      ))}
              </Select>
            </Field>

            <Field label="Line cung cấp" htmlFor="prov-line">
              <Select
                id="prov-line"
                value={form.providingLineId}
                onChange={(event) =>
                  setForm((current) => ({ ...current, providingLineId: event.target.value, employeeIds: [] }))
                }
                disabled={createBusy}
              >
                <option value="">Chọn line</option>
                {lines
                  .filter((line) => line.id !== form.requestingLineId)
                  .map((line) => (
                    <option key={line.id} value={line.id}>
                      {line.code} · {lineDisplayName(line.name)} ({line.headcount}/{line.requiredHeadcount})
                    </option>
                  ))}
              </Select>
            </Field>

            <Field
              label="Ngày mượn"
              htmlFor="start-date"
              hint="Chỉ mượn trong ngày; hết ca 14:00 tự trả về line gốc."
            >
              <Input
                id="start-date"
                type="date"
                value={form.startDate}
                onChange={(event) =>
                  setForm({
                    ...form,
                    startDate: event.target.value,
                    endDate: event.target.value,
                    employeeIds: [],
                  })
                }
                disabled={createBusy}
              />
            </Field>
          </div>

          <div className="flex flex-col gap-2">
            <Label>Cách chọn nhân viên</Label>
            <div className="grid w-fit grid-cols-2 gap-1 rounded-lg bg-surface-muted p-1">
              {(
                [
                  ["COUNT", "Theo số lượng"],
                  ["SPECIFIC", "Chọn nhân viên cụ thể"],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setForm({ ...form, mode, employeeIds: [] })}
                  aria-pressed={form.mode === mode}
                  className={cn(
                    "h-8 rounded-md px-3 text-xs font-medium transition-colors",
                    form.mode === mode
                      ? "border border-border bg-surface text-foreground shadow-sm"
                      : "text-muted hover:text-foreground",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {form.mode === "COUNT" ? (
            <Field label="Số người cần mượn" htmlFor="requested-count">
              <Input
                id="requested-count"
                type="number"
                min={1}
                max={100}
                value={form.requestedCount}
                onChange={(event) => setForm({ ...form, requestedCount: Number(event.target.value) })}
                className="w-32"
                disabled={createBusy}
              />
            </Field>
          ) : (
            <div className="flex flex-col gap-2">
              <Label>Nhân viên khả dụng ở line cung cấp</Label>
              <div className="max-h-52 overflow-y-auto rounded-lg border border-border">
                {availableLoading ? (
                  <p className="flex items-center gap-2 px-3 py-4 text-sm text-muted">
                    <Loader2 className="size-4 animate-spin" /> Đang tải danh sách…
                  </p>
                ) : available.length === 0 ? (
                  <p className="px-3 py-4 text-sm text-muted">Line này chưa có nhân viên đang làm.</p>
                ) : (
                  available.map((employee) => {
                    const checked = form.employeeIds.includes(employee.id);
                    return (
                      <label
                        key={employee.id}
                        className={cn(
                          "flex cursor-pointer items-center gap-3 border-b border-border px-3 py-2.5 last:border-b-0",
                          !employee.available && "cursor-not-allowed opacity-55",
                          checked && "bg-primary-soft/50",
                        )}
                      >
                        <input
                          type="checkbox"
                          className="size-4 accent-[var(--primary)]"
                          checked={checked}
                          disabled={!employee.available || createBusy}
                          onChange={() =>
                            setForm((current) => ({
                              ...current,
                              employeeIds: checked
                                ? current.employeeIds.filter((id) => id !== employee.id)
                                : [...current.employeeIds, employee.id],
                            }))
                          }
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-foreground">
                            {employee.fullName}
                          </span>
                          <span className="block text-xs text-muted tnum">{employee.employeeCode}</span>
                        </span>
                        <span className="text-xs text-muted">
                          {employee.available ? "" : "Đang bận"}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
              <p className="text-xs text-muted">Đã chọn {form.employeeIds.length} nhân viên.</p>
            </div>
          )}

          <Field label="Lý do cần hỗ trợ" htmlFor="reason">
            <Textarea
              id="reason"
              value={form.reason}
              onChange={(event) => setForm({ ...form, reason: event.target.value })}
              placeholder="Ví dụ: hai nhân viên nghỉ phép đột xuất, cần người cho công đoạn đóng gói."
              disabled={createBusy}
            />
          </Field>

          <Field label="Ghi chú thêm" htmlFor="transfer-note">
            <Textarea
              id="transfer-note"
              value={form.note}
              onChange={(event) => setForm({ ...form, note: event.target.value })}
              placeholder="Không bắt buộc"
              disabled={createBusy}
            />
          </Field>

          {error ? (
            <p role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger">
              {error}
            </p>
          ) : null}
        </form>
      </Dialog>

      <Dialog
        open={detail !== null}
        onClose={() => (actionBusy ? undefined : setDetail(null))}
        title={detail ? `${detail.requestingLineCode} cần hỗ trợ từ ${detail.providingLineCode}` : "Chi tiết yêu cầu"}
        description={detail ? `Tạo lúc ${displayDate(detail.createdAt)} bởi ${detail.requestedByName}` : undefined}
        size="lg"
        footer={
          detail ? (
            <>
              {canCancel(detail) ? (
                <Button variant="danger" onClick={() => void runAction("cancel")} disabled={actionBusy}>
                  Huỷ yêu cầu
                </Button>
              ) : null}
              {canApprove(detail) ? (
                <>
                  <Button variant="outline" onClick={() => void runAction("reject")} disabled={actionBusy}>
                    Từ chối
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => void runAction("approve")}
                    disabled={
                      actionBusy ||
                      (detail.items.length === 0 &&
                        (availableLoading ||
                          approveIds.length !== (detail.requestedCount ?? 0)))
                    }
                  >
                    {actionBusy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                    Duyệt yêu cầu
                  </Button>
                </>
              ) : null}
              {canComplete(detail) ? (
                <Button variant="primary" onClick={() => void runAction("complete")} disabled={actionBusy}>
                  {actionBusy ? <Loader2 className="size-4 animate-spin" /> : null}
                  Hoàn tất &amp; trả người về line
                </Button>
              ) : null}
            </>
          ) : null
        }
      >
        {detail ? (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={transferStatusMeta[detail.status].badge} dot={transferStatusMeta[detail.status].dot}>
                {transferStatusMeta[detail.status].label}
              </Badge>
              <Badge className="border-border bg-surface-muted text-muted">
                {detail.items.length || detail.requestedCount || 0} người
              </Badge>
              <span className="text-xs text-muted">
                {displayDate(detail.startDate) === displayDate(detail.endDate)
                  ? displayDate(detail.startDate)
                  : `${displayDate(detail.startDate)} – ${displayDate(detail.endDate)}`}
              </span>
            </div>

            <div className="rounded-lg border border-border bg-surface-muted px-4 py-3">
              <p className="text-xs text-muted">Lý do</p>
              <p className="mt-1 text-sm text-pretty text-foreground">{detail.reason}</p>
              {detail.note ? (
                <>
                  <p className="mt-3 text-xs text-muted">Ghi chú xử lý</p>
                  <p className="mt-1 text-sm text-pretty text-foreground">{detail.note}</p>
                </>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-xs text-muted">Line cần hỗ trợ</p>
                <p className="mt-0.5 font-medium">{detail.requestingLineName}</p>
              </div>
              <div>
                <p className="text-xs text-muted">Line cung cấp</p>
                <p className="mt-0.5 font-medium">{detail.providingLineName}</p>
              </div>
              <div>
                <p className="text-xs text-muted">Người quyết định</p>
                <p className="mt-0.5">{detail.decidedByName ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs text-muted">Thời điểm quyết định</p>
                <p className="mt-0.5">{detail.decidedAt ? displayDate(detail.decidedAt) : "—"}</p>
              </div>
            </div>

            {detail.items.length > 0 ? (
              <div>
                <h3 className="text-sm font-semibold text-foreground">Nhân viên điều chuyển</h3>
                <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
                  {detail.items.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 px-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">{item.fullName}</p>
                        <p className="text-xs text-muted tnum">
                          {item.employeeCode} · line gốc {item.homeLineCode}
                        </p>
                      </div>
                      <Badge
                        className={transferItemStatusMeta[item.status].badge}
                        dot={transferItemStatusMeta[item.status].dot}
                      >
                        {transferItemStatusMeta[item.status].label}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </div>
            ) : canApprove(detail) ? (
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Chọn nhân viên để duyệt ({approveIds.length}/{detail.requestedCount ?? 0})
                </h3>
                <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-border">
                  {availableLoading ? (
                    <p className="flex items-center gap-2 px-3 py-4 text-sm text-muted">
                      <Loader2 className="size-4 animate-spin" /> Đang tải danh sách…
                    </p>
                  ) : available.length === 0 ? (
                    <p className="px-3 py-4 text-sm text-muted">Line này hiện không còn người khả dụng.</p>
                  ) : (
                    available.map((employee) => {
                      const checked = approveIds.includes(employee.id);
                      return (
                        <label
                          key={employee.id}
                          className={cn(
                            "flex cursor-pointer items-center gap-3 border-b border-border px-3 py-2.5 last:border-b-0",
                            !employee.available && "cursor-not-allowed opacity-55",
                            checked && "bg-primary-soft/50",
                          )}
                        >
                          <input
                            type="checkbox"
                            className="size-4 accent-[var(--primary)]"
                            checked={checked}
                            disabled={!employee.available || actionBusy}
                            onChange={() =>
                              setApproveIds((current) =>
                                checked
                                  ? current.filter((id) => id !== employee.id)
                                  : [...current, employee.id],
                              )
                            }
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-foreground">
                              {employee.fullName}
                            </span>
                            <span className="block text-xs text-muted tnum">{employee.employeeCode}</span>
                          </span>
                          <span className="text-xs text-muted">{employee.available ? "" : "Đang bận"}</span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <p className="rounded-lg border border-border bg-surface-muted px-3 py-2.5 text-sm text-muted">
                {detail.status === "PENDING"
                  ? `Yêu cầu chưa chọn nhân viên cụ thể. Leader line ${detail.providingLineCode} sẽ chọn khi duyệt.`
                  : "Không có nhân viên nào được ghi nhận cho yêu cầu này."}
              </p>
            )}

            {(canApprove(detail) || canComplete(detail) || canCancel(detail)) && (
              <div className="flex flex-col gap-2">
                <Label htmlFor="action-note">Ghi chú xử lý (không bắt buộc)</Label>
                <Textarea
                  id="action-note"
                  value={actionNote}
                  onChange={(event) => setActionNote(event.target.value)}
                  placeholder="Ví dụ: đã cân đối lại line, chỉ có thể cho mượn 1 người."
                  disabled={actionBusy}
                />
              </div>
            )}

            {detailError ? (
              <p role="alert" className="flex items-start gap-2 rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                {detailError}
              </p>
            ) : null}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
