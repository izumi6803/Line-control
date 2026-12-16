import { headers } from "next/headers";
import QRCode from "qrcode";
import { requireUser } from "@/lib/auth";
import { QrPoster } from "@/components/qr/qr-poster";

export const dynamic = "force-dynamic";

export default async function QrPage() {
  await requireUser();
  const headerStore = await headers();
  const host =
    headerStore.get("x-forwarded-host")?.split(",")[0]?.trim() ??
    headerStore.get("host") ??
    "localhost:3000";
  const proto =
    headerStore.get("x-forwarded-proto")?.split(",")[0]?.trim() ??
    (host.startsWith("localhost") ? "http" : "https");
  const employeeUrl = `${proto}://${host}/employee`;
  const dataUrl = await QRCode.toDataURL(employeeUrl, {
    width: 720,
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark: "#0E4D64", light: "#FFFFFF" },
  });

  return <QrPoster dataUrl={dataUrl} employeeUrl={employeeUrl} />;
}
