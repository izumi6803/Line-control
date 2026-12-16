import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { Toaster } from "sonner";
import { PwaRegister } from "@/components/pwa/pwa-register";
import { LanguageProvider } from "@/components/i18n/language-provider";
import { ThemeProvider, type Theme } from "@/components/theme/theme-provider";
import type { Language } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: "Line Control — Workforce & Attendance",
  description: "Điểm danh, theo dõi nhân lực và điều phối nhân sự theo production line.",
  applicationName: "Line Control",
  appleWebApp: { capable: true, title: "Line Control", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#0E4D64",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const initialLang: Language = cookieStore.get("lc_lang")?.value === "en" ? "en" : "vi";
  const initialTheme: Theme = cookieStore.get("lc_theme")?.value === "dark" ? "dark" : "light";
  const manifestHref = headerStore.get("x-pathname")?.startsWith("/employee")
    ? "/employee/manifest.webmanifest"
    : "/manifest.webmanifest";

  return (
    <html lang={initialLang} className={initialTheme === "dark" ? "dark" : undefined} data-theme={initialTheme}>
      <head>
        <link rel="manifest" href={manifestHref} />
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
      </head>
      <body className="min-h-screen bg-background font-sans text-foreground">
        <ThemeProvider initialTheme={initialTheme}>
          <LanguageProvider initialLang={initialLang}>
            {children}
            <PwaRegister />
            <Toaster
              position="bottom-right"
              toastOptions={{
                style: {
                  background: "var(--surface)",
                  color: "var(--foreground)",
                  border: "1px solid var(--border)",
                  borderRadius: "10px",
                  boxShadow: "0 12px 32px -12px rgba(17,24,20,.28)",
                },
              }}
            />
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
