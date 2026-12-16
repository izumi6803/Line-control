"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  CalendarClock,
  ClipboardCheck,
  Clock3,
  Factory,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  QrCode,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { SessionUser } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { LanguageSwitch } from "@/components/i18n/language-provider";
import { ThemeSwitch } from "@/components/theme/theme-provider";
import { TransferNotifier } from "@/components/manpower/transfer-notifier";

type NavItem = { href: string; label: string; icon: React.ElementType };
type NavGroup = { label: string; items: NavItem[] };

const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "Tổng quan nhân lực",
  "/attendance": "Điểm danh",
  "/employees": "Nhân viên",
  "/manpower": "Điều phối nhân sự",
  "/support": "Nhân lực hỗ trợ",
  "/ot-coordination": "Đăng ký & điều phối OT",
  "/overtime": "Tăng ca (OT)",
  "/reports": "Báo cáo & xuất Excel",
  "/admin/lines": "Chuyền sản xuất",
  "/admin/shift": "Ca làm việc",
  "/admin/users": "Tài khoản & phân quyền",
  "/qr": "Mã QR cổng nhân viên",
};

function groupsFor(user: SessionUser): NavGroup[] {
  const groups: NavGroup[] = [
    {
      label: "Vận hành",
      items: [
        { href: "/dashboard", label: "Tổng quan", icon: LayoutDashboard },
        { href: "/attendance", label: "Điểm danh", icon: ClipboardCheck },
        { href: "/manpower", label: "Điều phối", icon: ArrowLeftRight },
        { href: "/support", label: "Nhân lực hỗ trợ", icon: Package },
        { href: "/ot-coordination", label: "Đăng ký OT", icon: CalendarClock },
        { href: "/overtime", label: "Tăng ca", icon: Clock3 },
      ],
    },
    {
      label: "Danh mục",
      items: [
        { href: "/employees", label: "Nhân viên", icon: Users },
        { href: "/reports", label: "Báo cáo", icon: FileSpreadsheet },
        { href: "/qr", label: "Mã QR", icon: QrCode },
      ],
    },
  ];

  if (user.role === "ADMIN") {
    groups.push({
      label: "Quản trị",
      items: [
        { href: "/admin/lines", label: "Chuyền sản xuất", icon: Factory },
        { href: "/admin/shift", label: "Ca làm việc", icon: Moon },
        { href: "/admin/users", label: "Tài khoản", icon: ShieldCheck },
      ],
    });
  }

  return groups;
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex size-8 items-center justify-center rounded-md bg-primary text-[11px] font-bold tracking-wide text-primary-foreground">
        LC
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold leading-tight text-foreground">Line Control</span>
        <span className="block text-[11px] leading-tight text-muted">Workforce &amp; attendance</span>
      </span>
    </div>
  );
}

function SidebarContent({ user, onNavigate }: { user: SessionUser; onNavigate?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = React.useState(false);

  async function logout() {
    setLoggingOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center border-b border-border px-4">
        <Brand />
      </div>

      <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-4">
        {groupsFor(user).map((group) => (
          <div key={group.label} className="mt-4 first:mt-0">
            <p className="px-3 pb-1.5 text-[11px] font-medium tracking-wide text-muted uppercase">
              {group.label}
            </p>
            <div className="flex flex-col gap-1">
              {group.items.map((item) => {
                const active =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-10 items-center gap-2.5 rounded-lg px-3 text-sm transition-colors",
                      active
                        ? "bg-primary-soft font-medium text-primary"
                        : "text-foreground/70 hover:bg-item-hover hover:text-foreground",
                    )}
                  >
                    <item.icon className="size-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-border p-3">
        <div className="flex items-center gap-2.5 rounded-lg px-1.5 py-2">
          <Avatar name={user.fullName} className="size-8" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-foreground" title={user.fullName}>
              {user.fullName}
            </p>
            <p className="truncate text-xs text-muted">
              {user.role === "ADMIN" ? "Quản trị viên" : user.line ? `Leader · ${user.line.code}` : "Leader"}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Đăng xuất"
            title="Đăng xuất"
            onClick={logout}
            disabled={loggingOut}
          >
            <LogOut className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

const MOBILE_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Tổng quan", icon: LayoutDashboard },
  { href: "/attendance", label: "Điểm danh", icon: ClipboardCheck },
  { href: "/manpower", label: "Điều phối", icon: ArrowLeftRight },
  { href: "/ot-coordination", label: "OT", icon: CalendarClock },
  { href: "/employees", label: "Nhân viên", icon: Users },
];

function MobileNav() {
  const pathname = usePathname();

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      aria-label="Điều hướng nhanh"
    >
      <div className="grid grid-cols-5">
        {MOBILE_ITEMS.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors",
                active ? "text-primary" : "text-muted hover:text-foreground",
              )}
            >
              <item.icon className="size-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function AppShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    setOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const title =
    PAGE_TITLES[pathname] ??
    PAGE_TITLES[Object.keys(PAGE_TITLES).find((key) => pathname.startsWith(key)) ?? ""] ??
    "Line Control";

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-64 shrink-0 border-r-0 bg-surface lg:block">
        <div className="fixed inset-y-0 left-0 w-64">
          <SidebarContent user={user} />
        </div>
      </aside>

      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/20" onClick={() => setOpen(false)} aria-hidden />
          <div className="absolute inset-y-0 left-0 w-72 border-r border-border bg-surface shadow-overlay">
            <SidebarContent user={user} onNavigate={() => setOpen(false)} />
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-border bg-surface px-4 sm:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label="Mở menu"
            onClick={() => setOpen(true)}
          >
            <Menu className="size-5" />
          </Button>
          <h1 className="truncate text-base font-semibold text-foreground">{title}</h1>
          <div className="ml-auto flex items-center gap-2">
            <LanguageSwitch />
            <ThemeSwitch />
          </div>
        </header>

        <main className="min-w-0 flex-1">
          <div className="w-full max-w-[1600px] p-4 pb-24 sm:p-6 lg:pb-6">{children}</div>
        </main>
      </div>

      <MobileNav />
      {user.role === "LEADER" && user.lineId ? (
        <TransferNotifier userId={user.id} />
      ) : null}
    </div>
  );
}
