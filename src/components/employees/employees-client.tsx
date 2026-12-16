"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Loader2, Pencil, Plus, Search, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import type { EmployeeDTO, LineOption, SkillOption } from "@/types";
import type { EmployeeStatus } from "@/lib/labels";
import { employeeStatusMeta } from "@/lib/labels";
import { dateOnlyString, displayDate, todayDateOnly } from "@/lib/date";
import { cn, lineDisplayName } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Avatar } from "@/components/ui/avatar";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { SkillPicker } from "./skill-picker";

type FilterStatus = "ALL" | EmployeeStatus;

const EMPTY_FORM = {
  employeeCode: "",
  fullName: "",
  homeLineId: "",
  joinDate: "",
  status: "NEW" as EmployeeStatus,
  note: "",
  station: "",
  skillId: "",
};

export function EmployeesClient({
  employees,
  lines,
  skills,
  isAdmin,
  myLineId,
}: {
  employees: EmployeeDTO[];
  lines: LineOption[];
  skills: SkillOption[];
  isAdmin: boolean;
  myLineId: string | null;
}) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [lineFilter, setLineFilter] = React.useState<string>("ALL");
  const [statusFilter, setStatusFilter] = React.useState<FilterStatus>("ALL");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<EmployeeDTO | null>(null);
  const [form, setForm] = React.useState(EMPTY_FORM);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [rows, setRows] = React.useState(employees);
  const [page, setPage] = React.useState(1);

  React.useEffect(() => {
    setRows(employees);
  }, [employees]);

  const availableLines = isAdmin ? lines : lines.filter((line) => line.id === myLineId);

  const counts = {
    ALL: rows.length,
    ACTIVE: rows.filter((employee) => employee.status === "ACTIVE").length,
    NEW: rows.filter((employee) => employee.status === "NEW").length,
    INACTIVE: rows.filter((employee) => employee.status === "INACTIVE").length,
  };

  React.useEffect(() => {
    setPage(1);
  }, [query, statusFilter, lineFilter]);

  const visible = rows.filter((employee) => {
    if (statusFilter !== "ALL" && employee.status !== statusFilter) return false;
    if (lineFilter !== "ALL" && employee.homeLineId !== lineFilter) return false;
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return (
      employee.fullName.toLowerCase().includes(needle) ||
      employee.employeeCode.toLowerCase().includes(needle)
    );
  });

  const PAGE_SIZE = 20;
  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  function openCreate() {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      homeLineId: myLineId ?? availableLines[0]?.id ?? "",
      joinDate: dateOnlyString(todayDateOnly()),
    });
    setError(null);
    setDialogOpen(true);
  }

  function openEdit(employee: EmployeeDTO) {
    setEditing(employee);
    setForm({
      employeeCode: employee.employeeCode,
      fullName: employee.fullName,
      homeLineId: employee.homeLineId,
      joinDate: dateOnlyString(employee.joinDate),
      status: employee.status,
      note: employee.note ?? "",
      station: employee.station ?? "",
      skillId: employee.skillId ?? "",
    });
    setError(null);
    setDialogOpen(true);
  }

  async function removeEmployee(employee: EmployeeDTO) {
    if (deletingId) return;
    const isArchived = employee.status === "INACTIVE";
    const confirmed = window.confirm(
      isArchived
        ? `Xoá vĩnh viễn ${employee.fullName} (${employee.employeeCode}) khỏi line và danh sách lưu trữ?\n\nToàn bộ dữ liệu điểm danh, OT, điều phối và hỗ trợ liên quan sẽ bị xoá.`
        : `Xoá ${employee.fullName} (${employee.employeeCode})?\n\nNếu nhân viên đã có lịch sử, hệ thống sẽ chuyển sang Đã nghỉ, gỡ khỏi điểm danh và danh sách hỗ trợ. Bấm xoá lần nữa để xoá vĩnh viễn khỏi line.`,
    );
    if (!confirmed) return;

    setDeletingId(employee.id);
    try {
      const response = await fetch(`/api/employees/${employee.id}`, { method: "DELETE" });
      const payload = (await response.json()) as {
        data?: { mode: "deleted" | "archived" };
        error?: string;
      };
      if (!response.ok || !payload.data) {
        throw new Error(payload.error || "Không thể xoá nhân sự.");
      }
      if (payload.data.mode === "deleted") {
        setRows((current) => current.filter((row) => row.id !== employee.id));
      } else {
        setRows((current) =>
          current.map((row) =>
            row.id === employee.id
              ? { ...row, status: "INACTIVE", deactivatedAt: new Date() }
              : row,
          ),
        );
      }
      toast.success(
        payload.data.mode === "deleted"
          ? isArchived
            ? "Đã xoá vĩnh viễn nhân sự khỏi line."
            : "Đã xoá nhân sự khỏi line."
          : "Đã chuyển nhân sự sang Đã nghỉ và gỡ khỏi điểm danh.",
      );
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể xoá nhân sự.");
    } finally {
      setDeletingId(null);
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    if (!form.employeeCode.trim()) {
      setError("Chưa nhập mã nhân viên.");
      return;
    }
    if (!form.fullName.trim()) {
      setError("Chưa nhập họ tên.");
      return;
    }
    if (!form.homeLineId) {
      setError("Chưa chọn production line.");
      return;
    }
    if (!form.joinDate) {
      setError("Chưa chọn ngày vào làm.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const response = await fetch(
        editing ? `/api/employees/${editing.id}` : "/api/employees",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(editing ? { id: editing.id } : {}),
            employeeCode: form.employeeCode.trim(),
            fullName: form.fullName.trim(),
            homeLineId: form.homeLineId,
            joinDate: form.joinDate,
            status: form.status,
            note: form.note.trim(),
            station: form.station.trim(),
            skillId: form.skillId || null,
          }),
        },
      );
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không lưu được nhân viên.");

      toast.success(editing ? "Đã cập nhật nhân viên." : "Đã thêm nhân viên.");
      setDialogOpen(false);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không lưu được nhân viên.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-surface p-1">
          {(
            [
              ["ALL", "Tất cả"],
              ["ACTIVE", "Đang làm"],
              ["NEW", "Mới"],
              ["INACTIVE", "Đã nghỉ"],
            ] as [FilterStatus, string][]
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setStatusFilter(value)}
              aria-pressed={statusFilter === value}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                statusFilter === value
                  ? "bg-secondary text-foreground"
                  : "text-muted hover:bg-item-hover hover:text-foreground",
              )}
            >
              {label}
              <span className="tabular-nums opacity-70">{counts[value]}</span>
            </button>
          ))}
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tìm mã hoặc tên"
              className="h-10 w-56 pl-9"
              aria-label="Tìm nhân viên"
            />
          </div>

          {isAdmin ? (
            <Select
              value={lineFilter}
              onChange={(event) => setLineFilter(event.target.value)}
              className="w-52"
              aria-label="Lọc theo line"
            >
              <option value="ALL">Tất cả line</option>
              {lines.map((line) => (
                <option key={line.id} value={line.id}>
                  {line.code} · {lineDisplayName(line.name)}
                </option>
              ))}
            </Select>
          ) : null}

          <Button variant="primary" onClick={openCreate} disabled={availableLines.length === 0}>
            <Plus className="size-4" />
            Thêm nhân viên
          </Button>
        </div>
      </div>

      <section className="card overflow-hidden">
        <div className="divide-y divide-border md:hidden">
          {pageRows.map((employee) => {
            const meta = employeeStatusMeta[employee.status];
            return (
              <div key={employee.id} className="flex flex-col gap-2.5 p-3">
                <div className="flex items-start gap-2.5">
                  <Avatar name={employee.fullName} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {employee.fullName}
                    </p>
                    <p className="text-xs text-muted tnum">
                      {employee.employeeCode} · {employee.homeLineCode}
                    </p>
                  </div>
                  <Badge className={meta.badge} dot={meta.dot}>
                    {meta.label}
                  </Badge>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Sửa ${employee.fullName}`}
                    onClick={() => openEdit(employee)}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Xoá ${employee.fullName}`}
                    onClick={() => void removeEmployee(employee)}
                    disabled={deletingId === employee.id}
                  >
                    {deletingId === employee.id ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Trash2 className="size-4 text-danger" />
                    )}
                  </Button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <SkillPicker employee={employee} skills={skills} />
                  <StationCell employee={employee} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[1040px] border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className="table-th">Nhân viên</th>
                <th className="table-th">Production line</th>
                <th className="table-th">Skill</th>
                <th className="table-th">Trạm</th>
                <th className="table-th hidden lg:table-cell">Ngày vào làm</th>
                <th className="table-th">Trạng thái</th>
                <th className="table-th hidden xl:table-cell">Ghi chú</th>
                <th className="table-th w-12">
                  <span className="sr-only">Thao tác</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((employee) => {
                const meta = employeeStatusMeta[employee.status];
                return (
                  <tr
                    key={employee.id}
                    className="border-b border-border last:border-b-0 hover:bg-surface-hover"
                  >
                    <td className="table-td">
                      <div className="flex items-center gap-3">
                        <Avatar name={employee.fullName} />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {employee.fullName}
                          </p>
                          <p className="text-xs text-muted tnum">{employee.employeeCode}</p>
                        </div>
                      </div>
                    </td>
                    <td className="table-td">
                      <span className="text-sm text-foreground">{employee.homeLineCode}</span>
                      <span className="ml-2 text-xs text-muted">
                        {lineDisplayName(employee.homeLineName)}
                      </span>
                    </td>
                    <td className="table-td">
                      <SkillPicker employee={employee} skills={skills} />
                    </td>
                    <td className="table-td">
                      <StationCell employee={employee} />
                    </td>
                    <td className="table-td hidden text-sm text-muted tnum lg:table-cell">
                      {displayDate(employee.joinDate)}
                    </td>
                    <td className="table-td">
                      <Badge className={meta.badge} dot={meta.dot}>
                        {meta.label}
                      </Badge>
                    </td>
                    <td className="table-td hidden max-w-[220px] xl:table-cell">
                      <span className="line-clamp-1 text-sm text-muted">{employee.note ?? "—"}</span>
                    </td>
                    <td className="table-td text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Sửa ${employee.fullName}`}
                        onClick={() => openEdit(employee)}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Xoá ${employee.fullName}`}
                        onClick={() => void removeEmployee(employee)}
                        disabled={deletingId === employee.id}
                      >
                        {deletingId === employee.id ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Trash2 className="size-4 text-danger" />
                        )}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {visible.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Không có nhân viên phù hợp"
            description="Thử đổi bộ lọc hoặc từ khoá tìm kiếm."
            action={
              rows.length === 0 ? (
                <Button variant="outline" onClick={openCreate}>
                  <Plus className="size-4" />
                  Thêm nhân viên đầu tiên
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setQuery("");
                    setStatusFilter("ALL");
                    setLineFilter("ALL");
                  }}
                >
                  Xoá bộ lọc
                </Button>
              )
            }
          />
        ) : (
          <div className="flex flex-wrap items-center gap-3 border-t border-border px-4 py-2.5 text-xs text-muted">
            <span>
              Hiển thị {(currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, visible.length)} / {visible.length} nhân viên
            </span>
            <div className="ml-auto flex items-center gap-2">
              <span className="tnum">
                Trang {currentPage}/{totalPages}
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Trang trước"
                disabled={currentPage <= 1}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Trang sau"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
        )}
      </section>

      <Dialog
        open={dialogOpen}
        onClose={() => (saving ? undefined : setDialogOpen(false))}
        title={editing ? "Sửa hồ sơ nhân viên" : "Thêm nhân viên"}
        description={
          editing
            ? "Chuyển trạng thái sang Đã nghỉ thay vì xoá để giữ lịch sử điểm danh."
            : "Nhân viên mới sẽ vào danh sách điểm danh của line ngay từ phiên tiếp theo."
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
              Huỷ
            </Button>
            <Button variant="primary" form="employee-form" type="submit" disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : null}
              {editing ? "Lưu thay đổi" : "Thêm nhân viên"}
            </Button>
          </>
        }
      >
        <form id="employee-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Mã nhân viên" htmlFor="employee-code">
              <Input
                id="employee-code"
                value={form.employeeCode}
                onChange={(event) => setForm({ ...form, employeeCode: event.target.value })}
                placeholder="DEMO-01001"
                className="tnum"
                disabled={saving}
              />
            </Field>
            <Field label="Họ và tên" htmlFor="employee-name">
              <Input
                id="employee-name"
                value={form.fullName}
                onChange={(event) => setForm({ ...form, fullName: event.target.value })}
                placeholder="Nhập họ và tên"
                disabled={saving}
              />
            </Field>
            <Field label="Production line" htmlFor="employee-line">
              <Select
                id="employee-line"
                value={form.homeLineId}
                onChange={(event) => setForm({ ...form, homeLineId: event.target.value })}
                disabled={saving || !isAdmin}
              >
                {availableLines.map((line) => (
                  <option key={line.id} value={line.id}>
                    {line.code} · {lineDisplayName(line.name)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Ngày vào làm" htmlFor="employee-join">
              <Input
                id="employee-join"
                type="date"
                value={form.joinDate}
                onChange={(event) => setForm({ ...form, joinDate: event.target.value })}
                disabled={saving}
              />
            </Field>
            <Field label="Trạng thái" htmlFor="employee-status">
              <Select
                id="employee-status"
                value={form.status}
                onChange={(event) =>
                  setForm({ ...form, status: event.target.value as EmployeeStatus })
                }
                disabled={saving}
              >
                <option value="NEW">Mới</option>
                <option value="ACTIVE">Đang làm</option>
                <option value="INACTIVE">Đã nghỉ</option>
              </Select>
            </Field>
            <Field label="Skill" htmlFor="employee-skill">
              <Select
                id="employee-skill"
                value={form.skillId}
                onChange={(event) => setForm({ ...form, skillId: event.target.value })}
                disabled={saving}
              >
                <option value="">Chưa gán skill</option>
                {skills.map((skill) => (
                  <option key={skill.id} value={skill.id}>
                    {skill.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Trạm hiện tại" htmlFor="employee-station">
              <Input
                id="employee-station"
                value={form.station}
                onChange={(event) => setForm({ ...form, station: event.target.value })}
                placeholder="Ví dụ: Trạm 3 — hàn"
                maxLength={80}
                disabled={saving}
              />
            </Field>
            <Field label="Ghi chú" htmlFor="employee-note" className="sm:col-span-2">
              <Textarea
                id="employee-note"
                value={form.note}
                onChange={(event) => setForm({ ...form, note: event.target.value })}
                placeholder="Không bắt buộc"
                disabled={saving}
              />
            </Field>
          </div>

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

function StationCell({ employee }: { employee: EmployeeDTO }) {
  const router = useRouter();
  const [value, setValue] = React.useState(employee.station ?? "");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    setValue(employee.station ?? "");
  }, [employee.id, employee.station]);

  async function save() {
    const next = value.trim();
    if (next === (employee.station ?? "").trim() || saving) return;

    setSaving(true);
    try {
      const response = await fetch(`/api/employees/${employee.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ station: next }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không lưu được trạm.");
      router.refresh();
    } catch (cause) {
      setValue(employee.station ?? "");
      toast.error(cause instanceof Error ? cause.message : "Không lưu được trạm.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="relative w-[150px]">
      <Input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onBlur={() => void save()}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        placeholder="Nhập trạm…"
        maxLength={80}
        aria-label={`Trạm của ${employee.fullName}`}
        className="h-8 pr-7 text-xs"
      />
      {saving ? (
        <Loader2 className="absolute top-1/2 right-2 size-3.5 -translate-y-1/2 animate-spin text-muted" />
      ) : null}
    </div>
  );
}
