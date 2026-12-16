import { requireAdmin } from "@/lib/auth";
import { displayDate } from "@/lib/date";
import { getCurrentShift, getShiftSettings } from "@/services/shift.service";
import { ShiftClient } from "@/components/admin/shift-client";

export default async function AdminShiftPage() {
  await requireAdmin();
  const [current, settings] = await Promise.all([getCurrentShift(), getShiftSettings()]);

  return (
    <ShiftClient
      initialMode={current.mode}
      todayLabel={displayDate(current.release.today)}
      dayReleaseMinute={settings.dayReleaseMinute}
      nightReleaseMinute={settings.nightReleaseMinute}
    />
  );
}
