import { requireUser } from "@/lib/auth";
import { listTransfers } from "@/services/transfer.service";
import { listLineOptions } from "@/services/line.service";
import { ManpowerClient } from "@/components/manpower/manpower-client";

export default async function ManpowerPage() {
  const user = await requireUser();
  const [requests, lines] = await Promise.all([listTransfers(user), listLineOptions()]);

  return (
    <ManpowerClient
      requests={requests}
      lines={lines}
      isAdmin={user.role === "ADMIN"}
      myLineId={user.lineId}
    />
  );
}
