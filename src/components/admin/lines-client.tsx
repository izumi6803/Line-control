"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Factory, Loader2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import type { LineOption } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input } from "@/components/ui/form";

const EMPTY = { code: "", name: "", requiredHeadcount: 5, isActive: true };

export function LinesClient({ lines }: { lines: LineOption[] }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<LineOption | null>(null);
  const [form, setForm] = React.useState(EMPTY);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY);
    setError(null);
    setOpen(true);
  }

  function openEdit(line: LineOption) {
    setEditing(line);
    setForm({
      code: line.code,
      name: line.name,
      requiredHeadcount: line.requiredHeadcount,
      isActive: line.isActive,
    });
    setError(null);
    setOpen(true);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError(null);

    if (!form.code.trim()) return setError("Chưa nhập mã line.");
    if (!form.name.trim()) return setError("Chưa nhập tên line.");
    if (form.requiredHeadcount < 0) return setError("Định biên không được âm.");

    setSaving(true);
    try {
      const response = await fetch(editing ? `/api/lines/${editing.id}` : "/api/lines", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editing ? { id: editing.id } : {}),
          code: form.code.trim(),
          name: form.name.trim(),
          requiredHeadcount: form.requiredHeadcount,
          isActive: form.isActive,
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không lưu được production line.");

      toast.success(editing ? "Đã cập nhật line." : "Đã tạo production line.");
      setOpen(false);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không lưu được production line.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-[65ch] text-sm text-pretty text-muted">
          Định biên dùng để tính trạng thái thiếu / đủ / có thể dư trên Workforce Dashboard. Leader được gán
          ở trang Tài khoản.
        </p>
        <Button variant="primary" onClick={openCreate}>
          <Plus className="size-4" />
          Thêm line
        </Button>
      </div>

      <section className="card overflow-hidden">
        {lines.length === 0 ? (
          <EmptyState
            icon={Factory}
            title="Chưa có production line"
            description="Tạo line đầu tiên trước khi thêm nhân viên."
            action={
              <Button variant="outline" onClick={openCreate}>
                <Plus className="size-4" />
                Thêm line
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse">
              <thead>
                <tr className="border-b border-border">
                  <th className="table-th">Mã</th>
                  <th className="table-th">Tên line</th>
                  <th className="table-th">Leader</th>
                  <th className="table-th text-right">Nhân sự</th>
                  <th className="table-th text-right">Định biên</th>
                  <th className="table-th">Trạng thái</th>
                  <th className="table-th w-12">
                    <span className="sr-only">Thao tác</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => (
                  <tr key={line.id} className="border-b border-border last:border-b-0 hover:bg-surface-hover">
                    <td className="table-td font-medium tnum">{line.code}</td>
                    <td className="table-td">{line.name}</td>
                    <td className="table-td text-sm text-muted">{line.leaderName ?? "Chưa gán"}</td>
                    <td className="table-td text-right tnum">{line.headcount}</td>
                    <td className="table-td text-right tnum">{line.requiredHeadcount}</td>
                    <td className="table-td">
                      {line.isActive ? (
                        <Badge className="border-success/15 bg-success-soft text-success" dot="bg-success">
                          Đang hoạt động
                        </Badge>
                      ) : (
                        <Badge className="border-border bg-secondary text-muted" dot="bg-muted">
                          Ngừng hoạt động
                        </Badge>
                      )}
                    </td>
                    <td className="table-td text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Sửa ${line.code}`}
                        onClick={() => openEdit(line)}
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
      </section>

      <Dialog
        open={open}
        onClose={() => (saving ? undefined : setOpen(false))}
        title={editing ? `Sửa ${editing.code}` : "Thêm production line"}
        description="Tắt hoạt động thay vì xoá để giữ lịch sử điểm danh và điều chuyển."
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Huỷ
            </Button>
            <Button variant="primary" form="line-form" type="submit" disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : null}
              {editing ? "Lưu thay đổi" : "Tạo line"}
            </Button>
          </>
        }
      >
        <form id="line-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Mã line" htmlFor="line-code">
              <Input
                id="line-code"
                value={form.code}
                onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })}
                placeholder="LA3"
                className="tnum"
                disabled={saving}
              />
            </Field>
            <Field label="Định biên" htmlFor="line-required" hint="Số người cần có mỗi ngày.">
              <Input
                id="line-required"
                type="number"
                min={0}
                max={500}
                value={form.requiredHeadcount}
                onChange={(event) => setForm({ ...form, requiredHeadcount: Number(event.target.value) })}
                disabled={saving}
              />
            </Field>
            <Field label="Tên line" htmlFor="line-name" className="sm:col-span-2">
              <Input
                id="line-name"
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                placeholder="Line A3 · Lắp ráp chi tiết"
                disabled={saving}
              />
            </Field>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-surface-muted px-3 py-2.5">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(event) => setForm({ ...form, isActive: event.target.checked })}
              className="mt-0.5 size-4 accent-[var(--primary)]"
              disabled={saving}
            />
            <span>
              <span className="block text-sm font-medium text-foreground">Đang hoạt động</span>
              <span className="mt-0.5 block text-xs text-muted">
                Line ngừng hoạt động không xuất hiện trong chọn line và dashboard.
              </span>
            </span>
          </label>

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
