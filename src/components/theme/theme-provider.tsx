"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

export type Theme = "light" | "dark";

type ThemeContextValue = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
};

const ThemeContext = React.createContext<ThemeContextValue | null>(null);
const THEME_COOKIE = "lc_theme";

export function ThemeProvider({
  initialTheme,
  children,
}: {
  initialTheme: Theme;
  children: React.ReactNode;
}) {
  const [theme, setThemeState] = React.useState<Theme>(initialTheme);

  React.useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  function setTheme(next: Theme) {
    setThemeState(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    document.documentElement.dataset.theme = next;
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  }

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = React.useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider");
  return context;
}

export function ThemeSwitch({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();

  return (
    <div
      className={cn("inline-flex items-center rounded-lg border border-border bg-surface p-0.5", className)}
      role="group"
      aria-label="Giao diện sáng/tối"
      data-no-i18n
    >
      <button
        type="button"
        onClick={() => setTheme("light")}
        aria-pressed={theme === "light"}
        aria-label="Giao diện sáng"
        title="Giao diện sáng"
        className={cn(
          "flex size-7 items-center justify-center rounded-md transition-colors",
          theme === "light" ? "bg-primary text-primary-foreground" : "text-muted hover:text-foreground",
        )}
      >
        <Sun className="size-3.5" />
      </button>
      <button
        type="button"
        onClick={() => setTheme("dark")}
        aria-pressed={theme === "dark"}
        aria-label="Giao diện tối"
        title="Giao diện tối"
        className={cn(
          "flex size-7 items-center justify-center rounded-md transition-colors",
          theme === "dark" ? "bg-primary text-primary-foreground" : "text-muted hover:text-foreground",
        )}
      >
        <Moon className="size-3.5" />
      </button>
    </div>
  );
}
