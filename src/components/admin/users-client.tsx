"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, Search, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import type { LineOption, UserDTO } from "@/types";
import { displayDate } from "@/lib/date";
import { lineDisplayName } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select, Textarea } from "@/components/ui/form";

const EMPTY = {
  email: "",
  fullName: "",
  password: "",
  role: "LEADER" as "LEADER" | "ADMIN",
  lineId: "",
  isActive: true,
};

export function UsersAdminClient({
  users,
  lines,
  currentUserId,
}: {
  users: UserDTO[];
  lines: LineOption[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<UserDTO | null>(null);
  const [form, setForm] = React.useState(EMPTY);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const visible = users.filter((user) => {
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return (
      user.fullName.toLowerCase().includes(needle) ||
      user.email.toLowerCase().includes(needle) ||
      (user.lineName ?? "").toLowerCase().includes(needle)
    );
  });

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY, lineId: lines[0]?.id ?? "" });
    setError(null);
    setOpen(true);
  }

  function openEdit(user: UserDTO) {
    setEditing(user);
    setForm({
      email: user.email,
      fullName: user.fullName,
      password: "",
      role: user.role,
      lineId: user.lineId ?? "",
      isActive: user.isActive,
    });
    setError(null);
    setOpen(true);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError(null);

    if (editing) {
      if (!form.fullName.trim()) return setError("Chưa nhập họ tên.");
      if (form.role === "LEADER" && !form.lineId) return setError("Leader phải được gán line.");
    } else {
      if (!form.email.trim()) return setError("Chưa nhập email.");
      if (!form.fullName.trim()) return setError("Chưa nhập họ tên.");
      if (form.password.length < 8) return setError("Mật khẩu cần ít nhất 8 ký tự.");
      if (form.role === "LEADER" && !form.lineId) return setError("Leader phải được gán line.");
    }

    setSaving(true);
    try {
      const response = await fetch(editing ? `/api/users/${editing.id}` : "/api/users", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editing
            ? {
                id: editing.id,
                fullName: form.fullName.trim(),
                lineId: form.role === "LEADER" ? form.lineId : null,
                isActive: form.isActive,
                password: form.password,
              }
            : {
                email: form.email.trim(),
                fullName: form.fullName.trim(),
                password: form.password,
                role: form.role,
                lineId: form.role === "LEADER" ? form.lineId : null,
              },
        ),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không lưu được tài khoản.");

      toast.success(editing ? "Đã cập nhật tài khoản." : "Đã tạo tài khoản.");
      setOpen(false);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không lưu được tài khoản.");
    } finally {
      setSaving(false);
    }
  }

  const leaderCount = users.filter((user) => user.role === "LEADER").length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="max-w-[65ch] text-sm text-pretty text-muted">
          Mỗi production line có tối đa một Leader đang hoạt động. Quản trị viên xem được toàn bộ line.
        </p>
        <div className="ml-auto flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tìm tên, email, line"
              className="h-10 w-56 pl-9"
              aria-label="Tìm tài khoản"
            />
          </div>
          <Button variant="primary" onClick={openCreate}>
            <Plus className="size-4" />
            Thêm tài khoản
          </Button>
        </div>
      </div>

      <section className="card overflow-hidden">
        {visible.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="Không có tài khoản phù hợp"
            description="Thử từ khoá khác hoặc tạo tài khoản Leader mới."
            action={
              <Button variant="outline" onClick={openCreate}>
                <Plus className="size-4" />
                Thêm tài khoản
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse">
              <thead>
                <tr className="border-b border-border">
                  <th className="table-th">Tài khoản</th>
                  <th className="table-th">Vai trò</th>
                  <th className="table-th">Production line</th>
                  <th className="table-th">Trạng thái</th>
                  <th className="table-th">Ngày tạo</th>
                  <th className="table-th w-12">
                    <span className="sr-only">Thao tác</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((user) => (
                  <tr key={user.id} className="border-b border-border last:border-b-0 hover:bg-surface-hover">
                    <td className="table-td">
                      <div className="flex items-center gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {user.fullName}
                            {user.id === currentUserId ? (
                              <span className="ml-2 text-xs font-normal text-muted">(bạn)</span>
                            ) : null}
                          </p>
                          <p className="truncate text-xs text-muted">{user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="table-td">
                      <Badge
                        className={
                          user.role === "ADMIN"
                            ? "border-primary/15 bg-primary-soft text-primary"
                            : "border-border bg-surface-muted text-muted"
                        }
                      >
                        {user.role === "ADMIN" ? "Quản trị viên" : "Leader"}
                      </Badge>
                    </td>
                    <td className="table-td text-sm">{user.lineName ?? "—"}</td>
                    <td className="table-td">
                      {user.isActive ? (
                        <Badge className="border-success/15 bg-success-soft text-success" dot="bg-success">
                          Đang hoạt động
                        </Badge>
                      ) : (
                        <Badge className="border-border bg-secondary text-muted" dot="bg-muted">
                          Đã khoá
                        </Badge>
                      )}
                    </td>
                    <td className="table-td text-sm text-muted tnum">{displayDate(user.createdAt)}</td>
                    <td className="table-td text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Sửa ${user.fullName}`}
                        onClick={() => openEdit(user)}
                      >
                        <Pencil className="size-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-border px-4 py-2.5 text-xs text-muted">
          {users.length} tài khoản · {leaderCount} Leader
        </div>
      </section>

      <Dialog
        open={open}
        onClose={() => (saving ? undefined : setOpen(false))}
        title={editing ? "Sửa tài khoản" : "Thêm tài khoản"}
        description={
          editing
            ? "Đổi mật khẩu để cấp lại quyền truy cập. Khoá tài khoản thay vì xoá."
            : "Tài khoản Leader cần được gán đúng production line đang chưa có Leader."
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Huỷ
            </Button>
            <Button variant="primary" form="user-form" type="submit" disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : null}
              {editing ? "Lưu thay đổi" : "Tạo tài khoản"}
            </Button>
          </>
        }
      >
        <form id="user-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="user-email" className="text-sm font-medium">
                Email
              </label>
              <Input
                id="user-email"
                type="email"
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                placeholder="leader.moi@linecontrol.vn"
                disabled={saving || editing !== null}
                autoComplete="off"
              />
              {editing ? <p className="text-xs text-muted">Email không thể đổi sau khi tạo.</p> : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="user-name" className="text-sm font-medium">
                Họ và tên
              </label>
              <Input
                id="user-name"
                value={form.fullName}
                onChange={(event) => setForm({ ...form, fullName: event.target.value })}
                placeholder="Nhập họ và tên"
                disabled={saving}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="user-role" className="text-sm font-medium">
                Vai trò
              </label>
              <Select
                id="user-role"
                value={form.role}
                onChange={(event) =>
                  setForm({ ...form, role: event.target.value as "LEADER" | "ADMIN" })
                }
                disabled={saving || editing !== null}
              >
                <option value="LEADER">Leader</option>
                <option value="ADMIN">Quản trị viên</option>
              </Select>
            </div>

            {form.role === "LEADER" ? (
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <label htmlFor="user-line" className="text-sm font-medium">
                  Production line phụ trách
                </label>
                <Select
                  id="user-line"
                  value={form.lineId}
                  onChange={(event) => setForm({ ...form, lineId: event.target.value })}
                  disabled={saving}
                >
                  <option value="">Chọn line</option>
                  {lines.map((line) => (
                    <option key={line.id} value={line.id}>
                      {line.code} · {lineDisplayName(line.name)}
                      {line.leaderName ? ` (đang: ${line.leaderName})` : ""}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}

            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="user-password" className="text-sm font-medium">
                {editing ? "Mật khẩu mới" : "Mật khẩu"}
              </label>
              <Input
                id="user-password"
                type="password"
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                placeholder={editing ? "Để trống nếu không đổi" : "Ít nhất 8 ký tự"}
                disabled={saving}
                autoComplete="new-password"
              />
            </div>
          </div>

          {editing ? (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-surface-muted px-3 py-2.5">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(event) => setForm({ ...form, isActive: event.target.checked })}
                className="mt-0.5 size-4 accent-[var(--primary)]"
                disabled={saving || editing.id === currentUserId}
              />
              <span>
                <span className="block text-sm font-medium text-foreground">Đang hoạt động</span>
                <span className="mt-0.5 block text-xs text-muted">
                  Tài khoản bị khoá không thể đăng nhập nhưng dữ liệu vẫn được giữ.
                </span>
              </span>
            </label>
          ) : null}

          {error ? (
            <p role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger">
              {error}
            </p>
          ) : null}
        </form>
      </Dialog>
    </div>
  );
}
