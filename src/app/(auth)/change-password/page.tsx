import { redirect } from "next/navigation";
import { KeyRound } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { LanguageSwitch } from "@/components/i18n/language-provider";
import { ThemeSwitch } from "@/components/theme/theme-provider";

export default async function ChangePasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.mustChangePassword) redirect("/dashboard");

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
            <h1 className="text-xl font-semibold text-foreground">Đổi mật khẩu lần đầu</h1>
            <p className="mt-1 text-sm text-pretty text-muted">
              Tài khoản dùng mật khẩu mặc định. Đổi mật khẩu để bảo vệ dữ liệu line.
            </p>
          </div>
        </div>

        <div className="card p-5">
          <div className="mb-5 flex items-center gap-2 text-sm text-muted">
            <KeyRound className="size-4" />
            <span>
              Đăng nhập: <span className="font-medium text-foreground">{user.username ?? user.email}</span>
            </span>
          </div>
          <ChangePasswordForm fullName={user.fullName} />
        </div>
      </div>
    </div>
  );
}
