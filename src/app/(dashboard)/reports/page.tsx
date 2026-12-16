import { requireUser } from "@/lib/auth";
import { listLineOptions } from "@/services/line.service";
import { ReportsClient } from "@/components/reports/reports-client";

export default async function ReportsPage() {
  const user = await requireUser();
  const lines = await listLineOptions();

  return (
    <ReportsClient
      lines={lines}
      isAdmin={user.role === "ADMIN"}
      myLineId={user.lineId}
      myLineLabel={user.line ? `${user.line.code} · ${user.line.name}` : "Line phụ trách"}
    />
  );
}
