import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { LoginForm } from "@/components/auth/login-form";
import { LanguageSwitch } from "@/components/i18n/language-provider";
import { ThemeSwitch } from "@/components/theme/theme-provider";
import { getCurrentUser } from "@/lib/auth";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(user.mustChangePassword ? "/change-password" : "/dashboard");

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <div className="absolute top-4 right-4 flex items-center gap-2">
        <LanguageSwitch />
        <ThemeSwitch />
      </div>
      <div className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-start gap-4">
          <span className="flex size-10 items-center justify-center rounded-lg bg-primary text-xs font-bold tracking-wide text-primary-foreground">
            LC
          </span>
          <div>
            <h1 className="text-xl font-semibold text-foreground">Đăng nhập vận hành</h1>
            <p className="mt-1 text-sm text-pretty text-muted">
              Dùng tài khoản Leader hoặc quản trị viên do nhà máy cấp. Phiên đăng nhập kéo dài 8 giờ.
            </p>
          </div>
        </div>

        <LoginForm />

        <Link
          href="/employee"
          className="mt-4 flex items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3 transition-colors hover:bg-surface-hover"
        >
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-foreground">Bạn là nhân viên?</p>
            <p className="mt-0.5 text-xs text-pretty text-muted">
              Kiểm tra OT hôm nay và đăng ký làm thêm — không cần đăng nhập.
            </p>
          </div>
          <ArrowRight className="size-4 shrink-0 text-muted" />
        </Link>
      </div>
    </div>
  );
}
