"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Clock3, Loader2, Moon, Sun } from "lucide-react";
import { toast } from "sonner";
import { minutesToTime, timeToMinutes } from "@/lib/date";
import type { ShiftMode } from "@/lib/shift";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";

const MODES: {
  mode: ShiftMode;
  label: string;
  icon: React.ElementType;
  window: string;
  ot: string;
  description: string;
}[] = [
  {
    mode: "DAY",
    label: "Ca ngày",
    icon: Sun,
    window: "06:00 – 14:00",
    ot: "OT 2 giờ / 4 giờ bắt đầu 14:00 ngay sau ca",
    description: "Ca sản xuất ban ngày, OT sau khi hết ca.",
  },
  {
    mode: "NIGHT",
    label: "Ca đêm",
    icon: Moon,
    window: "22:00 – 06:00 sáng hôm sau",
    ot: "OT 2 giờ bắt đầu 20:00 · OT 4 giờ bắt đầu 18:00",
    description: "Ca đêm qua ngày; OT chạy trước khi vào ca lúc 22:00.",
  },
];

export function ShiftClient({
  initialMode,
  todayLabel,
  dayReleaseMinute,
  nightReleaseMinute,
}: {
  initialMode: ShiftMode;
  todayLabel: string;
  dayReleaseMinute: number;
  nightReleaseMinute: number;
}) {
  const router = useRouter();
  const [mode, setMode] = React.useState<ShiftMode>(initialMode);
  const [saving, setSaving] = React.useState<ShiftMode | null>(null);
  const [dayRelease, setDayRelease] = React.useState(minutesToTime(dayReleaseMinute));
  const [nightRelease, setNightRelease] = React.useState(minutesToTime(nightReleaseMinute));
  const [savingRelease, setSavingRelease] = React.useState(false);

  async function change(next: ShiftMode) {
    if (next === mode || saving) return;
    setSaving(next);
    try {
      const response = await fetch("/api/admin/shift", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: next }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không đổi được ca.");
      setMode(next);
      toast.success(`Đã chuyển sang ${next === "DAY" ? "ca ngày" : "ca đêm"}.`);
      router.refresh();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Không đổi được ca.");
    } finally {
      setSaving(null);
    }
  }

  async function saveReleaseTimes() {
    if (savingRelease) return;
    const day = timeToMinutes(dayRelease);
    const night = timeToMinutes(nightRelease);
    if (Number.isNaN(day) || Number.isNaN(night)) {
      toast.error("Giờ công bố chưa đúng.");
      return;
    }

    setSavingRelease(true);
    try {
      const response = await fetch("/api/admin/shift", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dayReleaseMinute: day,
          nightReleaseMinute: night,
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không lưu được giờ công bố.");
      toast.success("Đã cập nhật giờ công bố OT.");
      router.refresh();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Không lưu được giờ công bố.");
    } finally {
      setSavingRelease(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Ca đang áp dụng</h2>
            <p className="mt-1 text-sm text-muted">
              Hôm nay {todayLabel}. Chỉ Admin được chuyển đổi toàn hệ thống.
            </p>
          </div>
          <Badge className="border-primary/20 bg-primary-soft text-primary">
            {mode === "DAY" ? "Ca ngày" : "Ca đêm"}
          </Badge>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {MODES.map((item) => {
            const active = item.mode === mode;
            const busy = saving === item.mode;
            return (
              <div
                key={item.mode}
                className={cn(
                  "rounded-xl border p-4 transition-colors",
                  active ? "border-primary bg-primary-soft/40" : "border-border bg-surface",
                )}
              >
                <div className="flex items-center gap-2">
                  <span className="flex size-9 items-center justify-center rounded-lg bg-surface-muted text-foreground">
                    <item.icon className="size-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{item.label}</p>
                    <p className="text-xs text-muted">{item.window}</p>
                  </div>
                </div>
                <p className="mt-3 text-sm text-pretty text-muted">{item.description}</p>
                <ul className="mt-2 space-y-1 text-xs text-muted">
                  <li>{item.ot}</li>
                  <li>
                    Công bố OT lúc{" "}
                    {item.mode === "DAY" ? dayRelease : nightRelease}
                  </li>
                </ul>
                <Button
                  variant={active ? "secondary" : "primary"}
                  size="sm"
                  className="mt-3 w-full"
                  disabled={active || Boolean(saving)}
                  onClick={() => void change(item.mode)}
                >
                  {busy ? <Loader2 className="size-4 animate-spin" /> : null}
                  {active ? "Đang áp dụng" : `Chuyển sang ${item.label.toLowerCase()}`}
                </Button>
              </div>
            );
          })}
        </div>

        <p className="mt-4 rounded-lg border border-warning/20 bg-warning-soft px-3 py-2 text-xs text-warning">
          Khi đổi ca, giờ bắt đầu OT của các kế hoạch hôm nay được cập nhật theo ca mới và OT tự động
          được đồng bộ. Giờ chấm công đã ghi trước đó không bị sửa.
        </p>
      </section>

      <section className="card p-5">
        <div className="flex items-center gap-2">
          <Clock3 className="size-4 text-muted" />
          <h2 className="text-sm font-semibold text-foreground">Giờ công bố OT</h2>
        </div>
        <p className="mt-1 text-sm text-pretty text-muted">
          Trước giờ này, cổng nhân viên chỉ hiện đếm ngược; đúng giờ mới hiện OT và mở đăng ký.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">
            Ca ngày
            <Input
              type="time"
              value={dayRelease}
              onChange={(event) => setDayRelease(event.target.value)}
              disabled={savingRelease}
              className="h-10 tnum"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">
            Ca đêm
            <Input
              type="time"
              value={nightRelease}
              onChange={(event) => setNightRelease(event.target.value)}
              disabled={savingRelease}
              className="h-10 tnum"
            />
          </label>
        </div>

        <Button
          variant="primary"
          size="sm"
          className="mt-4"
          onClick={() => void saveReleaseTimes()}
          disabled={savingRelease}
        >
          {savingRelease ? <Loader2 className="size-4 animate-spin" /> : <Clock3 className="size-4" />}
          Lưu giờ công bố
        </Button>
      </section>
    </div>
  );
}
