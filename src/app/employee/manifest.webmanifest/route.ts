import { NextResponse } from "next/server";

const manifest = {
  name: "Line Control · Employee OT",
  short_name: "LC Employee",
  description: "Cổng nhân viên: kiểm tra OT, chấm công và đăng ký làm thêm.",
  id: "/employee",
  start_url: "/employee",
  scope: "/employee",
  display: "standalone",
  background_color: "#F3F4F1",
  theme_color: "#0E4D64",
  lang: "vi",
  icons: [
    { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    {
      src: "/icons/icon-maskable-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    },
  ],
};

export function GET() {
  return NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
