import { requireAdmin } from "@/lib/auth";
import { listLineOptions } from "@/services/line.service";
import { LinesClient } from "@/components/admin/lines-client";

export default async function AdminLinesPage() {
  await requireAdmin();
  const lines = await listLineOptions(true);
  return <LinesClient lines={lines} />;
}
