import type { Metadata } from "next";
import { displayDate } from "@/lib/date";
import { shiftInfo } from "@/lib/shift";
import { getCurrentShift } from "@/services/shift.service";
import { EmployeeOtClient } from "@/components/public/employee-ot-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kiểm tra OT hôm nay · Line Control",
  description: "Cổng thông tin OT dành cho nhân viên nhà máy.",
  robots: { index: false, follow: false },
};

export default async function EmployeeOtPage() {
  const current = await getCurrentShift();
  const release = current.release;

  return (
    <EmployeeOtClient
      initialReleased={release.released}
      releaseAt={release.releaseAt.toISOString()}
      serverNow={release.serverNow.toISOString()}
      todayLabel={displayDate(release.today)}
      shift={shiftInfo(current.mode, current.releaseMinute)}
    />
  );
}
