"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { OtBorrowRequestDTO } from "@/types";
import { minutesToTime } from "@/lib/date";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const statusMeta: Record<
  OtBorrowRequestDTO["status"],
  { label: string; className: string }
> = {
  PENDING: { label: "Chờ line gốc duyệt", className: "border-warning/20 bg-warning-soft text-warning" },
  APPROVED: { label: "Đã duyệt", className: "border-success/20 bg-success-soft text-success" },
  REJECTED: { label: "Từ chối", className: "border-danger/20 bg-danger-soft text-danger" },
  CANCELLED: { label: "Đã huỷ", className: "border-border bg-surface-muted text-muted" },
};

export function BorrowRequestList({
  requests,
  myLineId,
  isAdmin,
}: {
  requests: OtBorrowRequestDTO[];
  myLineId: string | null;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = React.useState<string | null>(null);

  if (requests.length === 0) return null;

  async function decide(requestId: string, action: "approve" | "reject" | "cancel") {
    setBusyId(requestId);
    try {
      const response = await fetch(`/api/ot-borrow-requests/${requestId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không xử lý được yêu cầu.");
      toast.success(
        action === "approve"
          ? "Đã duyệt và tạo OT tại line nhận."
          : action === "reject"
            ? "Đã từ chối yêu cầu."
            : "Đã huỷ yêu cầu.",
      );
      router.refresh();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Không xử lý được yêu cầu.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="card overflow-hidden">
      <div className="border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold text-foreground">Yêu cầu mượn OT</h2>
        <p className="mt-0.5 text-xs text-muted">
          Line nhận gửi yêu cầu; Leader line đăng ký duyệt trước khi tạo OT.
        </p>
      </div>
      <div className="divide-y divide-border">
        {requests.map((request) => {
          const isHome = request.homeLineId === myLineId;
          const isRequester = request.requestingLineId === myLineId;
          const canApprove = request.status === "PENDING" && (isAdmin || isHome);
          const canCancel = request.status === "PENDING" && (isAdmin || isRequester);
          const meta = statusMeta[request.status];

          return (
            <div key={request.id} className="px-4 py-3">
              <div className="flex flex-wrap items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">
                    {request.homeLineName} <ArrowRight className="inline size-3.5 text-muted" />{" "}
                    {request.requestingLineName}
                  </p>
                  <p className="mt-0.5 text-xs text-muted tnum">
                    {minutesToTime(request.startMinute)}–{minutesToTime(request.endMinute)} ·{" "}
                    {request.items.length} nhân viên · {request.requestedByName} gửi
                  </p>
                </div>
                <Badge className={meta.className}>{meta.label}</Badge>
              </div>

              <details className="mt-2">
                <summary className="cursor-pointer text-xs font-medium text-primary">
                  Xem {request.items.length} nhân viên &amp; skill
                </summary>
                <ul className="mt-2 space-y-1.5">
                  {request.items.map((item) => (
                    <li key={item.registrationId} className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-medium text-foreground">{item.fullName}</span>
                      <span className="text-muted tnum">{item.employeeCode}</span>
                      <Badge className="border-border bg-surface-muted text-muted">
                        {item.skillName ?? "Chưa gán skill"}
                      </Badge>
                      <span className="text-muted">{item.station ?? "Chưa có trạm"}</span>
                    </li>
                  ))}
                </ul>
              </details>

              {canApprove || canCancel ? (
                <div className="mt-2 flex flex-wrap justify-end gap-2">
                  {canCancel ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void decide(request.id, "cancel")}
                      disabled={busyId === request.id}
                    >
                      {busyId === request.id ? <Loader2 className="size-3.5 animate-spin" /> : null}
                      Huỷ yêu cầu
                    </Button>
                  ) : null}
                  {canApprove ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void decide(request.id, "reject")}
                        disabled={busyId === request.id}
                      >
                        Từ chối
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => void decide(request.id, "approve")}
                        disabled={busyId === request.id}
                      >
                        {busyId === request.id ? <Loader2 className="size-3.5 animate-spin" /> : null}
                        Duyệt &amp; tạo OT
                      </Button>
                    </>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
