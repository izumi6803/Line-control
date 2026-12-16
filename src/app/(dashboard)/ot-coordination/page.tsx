import { requireUser } from "@/lib/auth";
import { displayDate } from "@/lib/date";
import { shiftInfo } from "@/lib/shift";
import { getCurrentShift } from "@/services/shift.service";
import { getPlansForUser, listRegistrationGroups } from "@/services/ot-registration.service";
import { listOtBorrowRequests } from "@/services/ot-borrow.service";
import { listLineOptions } from "@/services/line.service";
import { OtCoordinationClient } from "@/components/ot-coordination/ot-coordination-client";
import { PushToggle } from "@/components/pwa/push-toggle";

export const dynamic = "force-dynamic";

export default async function OtCoordinationPage() {
  const user = await requireUser();
  const current = await getCurrentShift();
  const release = current.release;

  const [plans, groups, lines, borrowRequests] = await Promise.all([
    getPlansForUser(user, release.today),
    listRegistrationGroups(release.today),
    listLineOptions(),
    listOtBorrowRequests(user, release.today),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <PushToggle publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} />
      <OtCoordinationClient
        plans={plans}
        groups={groups}
        lines={lines}
        borrowRequests={borrowRequests}
        shift={shiftInfo(current.mode, current.releaseMinute)}
        isAdmin={user.role === "ADMIN"}
        myLineId={user.lineId}
        todayLabel={displayDate(release.today)}
        release={{ released: release.released, releaseAt: release.releaseAt.toISOString(), serverNow: release.serverNow.toISOString() }}
      />
    </div>
  );
}
