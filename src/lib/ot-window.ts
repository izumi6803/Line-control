import { parseDateOnly } from "./date";
import { clockLabel, getShiftDefinition, type ShiftDefinition, type ShiftMode } from "./shift";

export const OT_RELEASE_MINUTE = 10 * 60; // legacy day-shift constant

export type OtReleaseState = {
  today: Date;
  todayString: string;
  minutes: number;
  released: boolean;
  releaseAt: Date;
  serverNow: Date;
  timeLabel: string;
  releaseMinute: number;
  mode: ShiftMode;
  shift: ShiftDefinition;
};

function zonedParts(now: Date) {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Saigon",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(
    formatter
      .formatToParts(now)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  };
}

/**
 * The daily OT status is hidden from employees until 10:00 Asia/Saigon.
 * Vietnam has no daylight saving, so 10:00 local is 03:00 UTC.
 */
export function getOtReleaseState(
  now = new Date(),
  mode: ShiftMode = "DAY",
  releaseMinute?: number,
): OtReleaseState {
  const parts = zonedParts(now);
  const todayString = `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
  const minutes = parts.hour * 60 + parts.minute;
  const base = getShiftDefinition(mode);
  const configuredRelease = releaseMinute ?? base.releaseMinute;
  const shift: ShiftDefinition = {
    ...base,
    releaseMinute: configuredRelease,
    releaseLabel: clockLabel(configuredRelease),
  };
  // releaseMinute is a wall-clock time in Asia/Saigon (UTC+7).
  const releaseAt = new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day) + (configuredRelease - 7 * 60) * 60_000,
  );

  return {
    today: parseDateOnly(todayString),
    todayString,
    minutes,
    released: minutes >= configuredRelease,
    releaseAt,
    serverNow: now,
    timeLabel: `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`,
    releaseMinute: configuredRelease,
    mode,
    shift,
  };
}

export function isOtReleased(now = new Date(), mode: ShiftMode = "DAY"): boolean {
  return getOtReleaseState(now, mode).released;
}
