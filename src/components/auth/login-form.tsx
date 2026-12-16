"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";

export function LoginForm() {
  const router = useRouter();
  const [identifier, setIdentifier] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    setError(null);
    if (!identifier.trim()) {
      setError("Chưa nhập tên đăng nhập hoặc email.");
      return;
    }
    if (!password) {
      setError("Chưa nhập mật khẩu.");
      return;
    }

    setPending(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      const payload = (await response.json()) as {
        error?: string;
        mustChangePassword?: boolean;
      };

      if (!response.ok) {
        setError(payload.error ?? "Tên đăng nhập/email hoặc mật khẩu chưa đúng.");
        setPassword("");
        setPending(false);
        document.getElementById("password")?.focus();
        return;
      }

      router.push(payload.mustChangePassword ? "/change-password" : "/dashboard");
      router.refresh();
    } catch {
      setError("Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} method="post" action="/login" className="flex flex-col gap-5" noValidate>
      <Field label="Email hoặc tên đăng nhập" htmlFor="identifier">
        <Input
          id="identifier"
          name="identifier"
          type="text"
          autoComplete="username"
          autoFocus
          placeholder=""
          className="h-12"
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
          disabled={pending}
        />
      </Field>

      <div className="flex flex-col gap-2">
        <label htmlFor="password" className="text-sm font-medium text-foreground">
          Mật khẩu
        </label>
        <div className="relative">
          <Input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Nhập mật khẩu"
            className="h-12 pr-11"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={pending}
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            className="absolute top-1/2 right-1 flex size-10 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:text-foreground"
            aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </div>

      {error ? (
        <p role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}

      <Button type="submit" variant="primary" className="h-12 w-full" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : null}
        {pending ? "Đang đăng nhập…" : "Đăng nhập"}
      </Button>
    </form>
  );
}
