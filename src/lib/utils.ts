import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/** "Line A1 · Lắp ráp thân" -> "Lắp ráp thân". */
export function lineDisplayName(name: string): string {
  return name.replace(/^Line\s+[\w-]+\s*·\s*/i, "").trim();
}

/** A compact "Line Trổ" label for selects and dense cells. */
export function lineCompact(code: string, name: string): string {
  return `${code} · ${lineDisplayName(name)}`;
}

export function displayNumber(value: number): string {
  return new Intl.NumberFormat("vi-VN").format(value);
}
