import { requireUser } from "@/lib/auth";
import { listLineOptions } from "@/services/line.service";
import { getAttendanceSession, getSessionHistory } from "@/services/attendance.service";
import { ServiceError } from "@/lib/errors";
import { dateOnlyString, isDateOnly } from "@/lib/date";
import { shiftInfo } from "@/lib/shift";
import { getCurrentShift } from "@/services/shift.service";
import { AttendanceClient } from "@/components/attendance/attendance-client";
import type { AttendanceSessionDTO } from "@/types";

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ lineId?: string; date?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const currentShift = await getCurrentShift();
  const lines = await listLineOptions();
  const today = currentShift.release.today;
  const dateStr = params.date && isDateOnly(params.date) ? params.date : dateOnlyString(today);

  let lineId: string | undefined;
  if (user.role === "ADMIN") {
    lineId = lines.find((line) => line.id === params.lineId)?.id ?? lines[0]?.id;
  } else {
    lineId = user.lineId ?? undefined;
  }

  let session: AttendanceSessionDTO | null = null;
  let error: string | null = null;

  if (!lineId) {
    error = "Tài khoản chưa được gán production line. Liên hệ quản trị viên.";
  } else {
    try {
      session = await getAttendanceSession(user, lineId, dateStr);
    } catch (cause) {
      error = cause instanceof ServiceError ? cause.message : "Không tải được phiên điểm danh.";
    }
  }

  const history = session
    ? (await getSessionHistory(session.id)).map((item) => ({
        id: item.id,
        action: item.action,
        createdAt: item.createdAt,
        actorName: item.actor?.fullName ?? "Hệ thống",
      }))
    : [];

  return (
    <AttendanceClient
      session={session}
      lines={lines}
      lineId={lineId ?? ""}
      date={dateStr}
      canSelectLine={user.role === "ADMIN"}
      initialError={error}
      history={history}
      shift={shiftInfo(currentShift.mode, currentShift.releaseMinute)}
    />
  );
}
