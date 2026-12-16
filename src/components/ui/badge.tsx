import { cn } from "@/lib/utils";

export function Badge({
  children,
  className,
  dot,
}: {
  children: React.ReactNode;
  className?: string;
  dot?: string | boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        className,
      )}
    >
      {dot ? (
        <span
          className={cn("size-1.5 shrink-0 rounded-full", dot === true ? "bg-current" : dot)}
          aria-hidden
        />
      ) : null}
      {children}
    </span>
  );
}
