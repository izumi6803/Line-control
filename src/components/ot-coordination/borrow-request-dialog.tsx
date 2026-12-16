"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Users } from "lucide-react";
import { toast } from "sonner";
import type { BorrowableRegistrationDTO, OtRegistrationGroupDTO } from "@/types";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/form";

export function BorrowRequestDialog({
  open,
  group,
  requestingLineId,
  onClose,
}: {
  open: boolean;
  group: OtRegistrationGroupDTO | null;
  requestingLineId: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [candidates, setCandidates] = React.useState<BorrowableRegistrationDTO[]>([]);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [startTime, setStartTime] = React.useState("14:00");
  const [endTime, setEndTime] = React.useState("16:00");
  const [note, setNote] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open || !group) return;
    setCandidates([]);
    setSelected(new Set());
    setNote("");
    setError(null);
    setStartTime("14:00");
    setEndTime("16:00");

    const controller = new AbortController();
    setLoading(true);
    fetch(`/api/ot-borrow-requests/available?homeLineId=${group.homeLineId}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const payload = (await response.json()) as {
          data?: BorrowableRegistrationDTO[];
          error?: string;
        };
        if (!response.ok || !payload.data) {
          throw new Error(payload.error ?? "Không tải được danh sách đăng ký.");
        }
        setCandidates(payload.data);
      })
      .catch((cause) => {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setError(cause instanceof Error ? cause.message : "Không tải được danh sách đăng ký.");
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [open, group]);

  function toggle(registrationId: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(registrationId)) next.delete(registrationId);
      else next.add(registrationId);
      return next;
    });
  }

  function toggleAll() {
    setSelected((current) =>
      current.size === candidates.length
        ? new Set()
        : new Set(candidates.map((candidate) => candidate.registrationId)),
    );
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!group || saving) return;
    setError(null);

    if (selected.size === 0) {
      setError("Chọn ít nhất một nhân viên để mượn OT.");
      return;
    }
    if (!requestingLineId) {
      setError("Tài khoản chưa được gán line nhận OT.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/ot-borrow-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          homeLineId: group.homeLineId,
          requestingLineId,
          registrationIds: [...selected],
          startTime,
          endTime,
          note,
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không gửi được yêu cầu.");

      toast.success("Đã gửi yêu cầu tới Leader line đăng ký.");
      onClose();
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không gửi được yêu cầu.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => (saving ? undefined : onClose())}
      title="Gửi yêu cầu mượn OT"
      description={
        group
          ? `${group.homeLineName} · ${group.count} người đăng ký · Leader line này sẽ duyệt`
          : undefined
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Huỷ
          </Button>
          <Button
            variant="primary"
            type="submit"
            form="borrow-request-form"
            disabled={saving || loading || selected.size === 0}
          >
            {saving ? <Loader2 className="size-4 animate-spin" /> : null}
            Gửi yêu cầu ({selected.size})
          </Button>
        </>
      }
    >
      <form id="borrow-request-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-foreground">Chọn nhân viên muốn mượn</p>
          {candidates.length > 0 ? (
            <Button type="button" variant="ghost" size="sm" onClick={toggleAll} disabled={saving}>
              {selected.size === candidates.length ? "Bỏ chọn tất cả" : "Chọn tất cả"}
            </Button>
          ) : null}
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-lg border border-border py-8 text-sm text-muted">
            <Loader2 className="size-4 animate-spin" />
            Đang tải danh sách…
          </div>
        ) : candidates.length === 0 ? (
          <div className="rounded-lg border border-border px-4 py-6 text-center">
            <Users className="mx-auto size-5 text-muted" />
            <p className="mt-2 text-sm text-muted">
              Không còn nhân viên nào khả dụng (đã được line khác yêu cầu).
            </p>
          </div>
        ) : (
          <div className="max-h-[300px] overflow-y-auto rounded-lg border border-border">
            {candidates.map((candidate) => {
              const checked = selected.has(candidate.registrationId);
              return (
                <button
                  key={candidate.registrationId}
                  type="button"
                  onClick={() => toggle(candidate.registrationId)}
                  aria-pressed={checked}
                  disabled={saving}
                  className={cn(
                    "flex w-full items-start gap-3 border-b border-border px-3 py-2.5 text-left last:border-b-0",
                    checked ? "bg-primary-soft" : "hover:bg-item-hover",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border",
                      checked
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border-strong bg-surface",
                    )}
                  >
                    {checked ? <Check className="size-3" /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium text-foreground">
                        {candidate.fullName}
                      </span>
                      <span className="text-xs text-muted tnum">{candidate.employeeCode}</span>
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Badge className="border-border bg-surface-muted text-muted">
                        {candidate.skillName ?? "Chưa gán skill"}
                      </Badge>
                      <span className="text-xs text-muted">{candidate.station ?? "Chưa có trạm"}</span>
                      <span className="text-xs text-muted tnum">
                        · muốn {Math.round(candidate.requestedMinutes / 30) / 2} giờ
                      </span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Bắt đầu OT" htmlFor="borrow-start">
            <Input
              id="borrow-start"
              type="time"
              value={startTime}
              onChange={(event) => setStartTime(event.target.value)}
              disabled={saving}
            />
          </Field>
          <Field label="Kết thúc OT" htmlFor="borrow-end">
            <Input
              id="borrow-end"
              type="time"
              value={endTime}
              onChange={(event) => setEndTime(event.target.value)}
              disabled={saving}
            />
          </Field>
        </div>

        <Field label="Ghi chú" htmlFor="borrow-note" hint="Không bắt buộc.">
          <Textarea
            id="borrow-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Ví dụ: cần người hỗ trợ đóng gói cuối ca."
            maxLength={300}
            disabled={saving}
          />
        </Field>

        {error ? (
          <p
            role="alert"
            className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger"
          >
            {error}
          </p>
        ) : null}
      </form>
    </Dialog>
  );
}
