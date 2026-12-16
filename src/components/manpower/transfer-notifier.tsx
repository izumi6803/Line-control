"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellRing, X } from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "@/components/i18n/language-provider";

type IncomingRequest = {
  id: string;
  requestingLineName: string;
  requestedCount: number | null;
  items: { id: string }[];
  createdAt: string;
};

type BannerState = {
  newest: IncomingRequest;
  pendingCount: number;
  ids: string[];
};

function loadSeen(key: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(key);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function markSeen(key: string, ids: string[]) {
  try {
    const seen = loadSeen(key);
    ids.forEach((id) => seen.add(id));
    window.localStorage.setItem(key, JSON.stringify([...seen].slice(-100)));
  } catch {
    // localStorage can be unavailable in private mode; polling still works.
  }
}

function timeLabel(value: string): string {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Saigon",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

export function TransferNotifier({ userId }: { userId: string }) {
  const router = useRouter();
  const { lang } = useLanguage();
  const [banner, setBanner] = React.useState<BannerState | null>(null);
  const seenKey = `lc_transfer_seen_${userId}`;
  const toastSeenRef = React.useRef<Set<string>>(new Set());

  React.useEffect(() => {
    let stopped = false;
    let timer: number | undefined;

    const copy =
      lang === "en"
        ? {
            title: "New manpower request",
            body: (name: string, count: number) => `${name} needs ${count} worker${count === 1 ? "" : "s"} for today.`,
            view: "View",
            dismiss: "Dismiss",
          }
        : {
            title: "Yêu cầu mượn người mới",
            body: (name: string, count: number) => `${name} cần ${count} người cho hôm nay.`,
            view: "Xem",
            dismiss: "Đóng",
          };

    const poll = async () => {
      try {
        const response = await fetch("/api/transfers/incoming", { cache: "no-store" });
        if (!response.ok) return;
        const payload = (await response.json()) as {
          data?: { requests?: IncomingRequest[] };
        };
        const requests = payload.data?.requests ?? [];
        if (stopped) return;

        if (requests.length === 0) {
          setBanner(null);
          return;
        }

        const seen = loadSeen(seenKey);
        const unseen = requests.filter(
          (request) => !seen.has(request.id) && !toastSeenRef.current.has(request.id),
        );

        if (unseen.length > 0) {
          unseen.forEach((request) => toastSeenRef.current.add(request.id));
          const newest = unseen[0];
          const count = newest.requestedCount ?? newest.items.length;
          setBanner({
            newest,
            pendingCount: requests.length,
            ids: requests.map((request) => request.id),
          });
          toast.info(copy.title, {
            description: copy.body(newest.requestingLineName, count),
            duration: 10_000,
            action: {
              label: copy.view,
              onClick: () => {
                markSeen(seenKey, requests.map((request) => request.id));
                setBanner(null);
                router.push("/manpower");
              },
            },
          });
        }
      } catch {
        // Keep polling; a temporary network error should not break the page.
      } finally {
        if (!stopped) timer = window.setTimeout(poll, 5_000);
      }
    };

    void poll();
    const onFocus = () => void poll();
    window.addEventListener("focus", onFocus);

    return () => {
      stopped = true;
      if (timer) window.clearTimeout(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [seenKey, lang]);

  if (!banner) return null;

  const count = banner.newest.requestedCount ?? banner.newest.items.length;
  const isEnglish = lang === "en";

  return (
    <div
      className="fixed top-[4.5rem] inset-x-4 z-50 sm:left-auto sm:right-4 sm:w-[390px]"
      role="status"
      aria-live="assertive"
    >
      <div className="card border-warning/40 bg-surface p-3 shadow-overlay">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-warning-soft text-warning">
            <BellRing className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground">
              {isEnglish ? "New manpower request" : "Yêu cầu mượn người mới"}
            </p>
            <p className="mt-0.5 text-xs text-pretty text-muted">
              {isEnglish
                ? `${banner.newest.requestingLineName} needs ${count} worker${count === 1 ? "" : "s"} · ${timeLabel(banner.newest.createdAt)}`
                : `${banner.newest.requestingLineName} cần ${count} người · ${timeLabel(banner.newest.createdAt)}`}
            </p>
            <div className="mt-2 flex items-center gap-3">
              <Link
                href="/manpower"
                onClick={() => {
                  markSeen(seenKey, banner.ids);
                  setBanner(null);
                }}
                className="text-xs font-semibold text-primary hover:underline"
              >
                {isEnglish ? "View request" : "Xem yêu cầu"}
              </Link>
              {banner.pendingCount > 1 ? (
                <span className="text-[11px] text-muted">
                  {isEnglish
                    ? `${banner.pendingCount} pending`
                    : `${banner.pendingCount} yêu cầu đang chờ`}
                </span>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            aria-label={isEnglish ? "Dismiss" : "Đóng"}
            onClick={() => {
              markSeen(seenKey, banner.ids);
              setBanner(null);
            }}
            className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-hover hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
