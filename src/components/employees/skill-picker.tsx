"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { EmployeeDTO, SkillOption } from "@/types";
import { cn } from "@/lib/utils";

type MenuPosition = {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
};

function calculatePosition(rect: DOMRect, itemCount: number): MenuPosition {
  const width = 192;
  const padding = 8;
  const gap = 4;
  const estimatedHeight = Math.min(320, itemCount * 36 + 16);
  const spaceBelow = window.innerHeight - rect.bottom - gap - padding;
  const spaceAbove = rect.top - gap - padding;
  const openAbove = spaceBelow < Math.min(estimatedHeight, 180) && spaceAbove > spaceBelow;
  const maxHeight = Math.max(120, Math.min(estimatedHeight, openAbove ? spaceAbove : spaceBelow));
  const top = openAbove
    ? Math.max(padding, rect.top - maxHeight - gap)
    : Math.min(window.innerHeight - maxHeight - padding, rect.bottom + gap);
  const left = Math.min(
    Math.max(padding, rect.right - width),
    window.innerWidth - width - padding,
  );

  return { left, top, width, maxHeight };
}

export function SkillPicker({
  employee,
  skills,
}: {
  employee: EmployeeDTO;
  skills: SkillOption[];
}) {
  const router = useRouter();
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [position, setPosition] = React.useState<MenuPosition | null>(null);

  const itemCount = skills.length + (employee.skillId ? 1 : 0);
  const menuId = `skill-menu-${employee.id}`;

  const close = React.useCallback(() => {
    setOpen(false);
    setPosition(null);
  }, []);

  function toggle() {
    if (open) {
      close();
      return;
    }
    if (!buttonRef.current) return;
    setPosition(calculatePosition(buttonRef.current.getBoundingClientRect(), itemCount));
    setOpen(true);
  }

  React.useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
        buttonRef.current?.focus();
      }
    };
    const onResize = () => close();
    const onScroll = (event: Event) => {
      // Scrolling inside the menu must not close it; page/table scroll should.
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) return;
      close();
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, true);

    const timer = window.setTimeout(() => {
      const selected = menuRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
      const first = menuRef.current?.querySelector<HTMLElement>('[role="option"]');
      (selected ?? first)?.focus();
    }, 20);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll, true);
      window.clearTimeout(timer);
    };
  }, [open, close]);

  function onMenuKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const options = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? [],
    );
    if (options.length === 0) return;
    const current = options.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      event.key === "ArrowDown"
        ? options[(current + 1 + options.length) % options.length]
        : options[(current - 1 + options.length) % options.length];
    next?.focus();
  }

  async function choose(skillId: string | null) {
    if (saving) return;
    if (skillId === employee.skillId) {
      close();
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(`/api/employees/${employee.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skillId }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không gán được skill.");

      toast.success("Đã cập nhật skill.");
      close();
      router.refresh();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Không gán được skill.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Chọn skill cho ${employee.fullName}`}
        disabled={saving}
        className={cn(
          "inline-flex h-8 w-[150px] items-center justify-between gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors disabled:opacity-60",
          employee.skillId
            ? "border-transparent bg-secondary text-foreground hover:bg-surface-hover"
            : "border-border-strong bg-surface text-foreground hover:bg-surface-hover",
        )}
      >
        <span className="truncate">{employee.skillName ?? "Chọn skill"}</span>
        {saving ? (
          <Loader2 className="size-3.5 shrink-0 animate-spin text-muted" />
        ) : (
          <ChevronDown
            className={cn("size-3.5 shrink-0 text-muted transition-transform", open && "rotate-180")}
          />
        )}
      </button>

      {open && position
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="listbox"
              aria-label={`Skill của ${employee.fullName}`}
              tabIndex={-1}
              onKeyDown={onMenuKeyDown}
              style={{
                position: "fixed",
                left: position.left,
                top: position.top,
                width: position.width,
                maxHeight: position.maxHeight,
              }}
              className="z-[60] overflow-y-auto rounded-lg border border-border bg-surface p-1 shadow-overlay outline-none"
            >
              {skills.map((skill) => {
                const selected = employee.skillId === skill.id;
                return (
                  <button
                    key={skill.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => void choose(skill.id)}
                    disabled={saving}
                    className={cn(
                      "flex h-9 w-full items-center gap-2 rounded-md px-2 text-left text-sm transition-colors",
                      selected
                        ? "bg-primary-soft font-medium text-primary"
                        : "text-foreground/80 hover:bg-item-hover hover:text-foreground",
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">{skill.name}</span>
                    {selected ? <Check className="size-3.5 shrink-0" /> : null}
                  </button>
                );
              })}

              {employee.skillId ? (
                <div className="mt-1 border-t border-border pt-1">
                  <button
                    type="button"
                    role="option"
                    aria-selected={false}
                    onClick={() => void choose(null)}
                    disabled={saving}
                    className="flex h-9 w-full items-center rounded-md px-2 text-left text-xs text-muted transition-colors hover:bg-item-hover hover:text-foreground"
                  >
                    Bỏ chọn skill
                  </button>
                </div>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
