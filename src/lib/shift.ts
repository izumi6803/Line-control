export type ShiftMode = "DAY" | "NIGHT";

export type ShiftDefinition = {
  mode: ShiftMode;
  label: string;
  startMinute: number;
  endMinute: number;
  windowLabel: string;
  releaseMinute: number;
  releaseLabel: string;
  ot2StartMinute: number;
  ot4StartMinute: number;
  overnight: boolean;
};

export const SHIFTS: Record<ShiftMode, ShiftDefinition> = {
  DAY: {
    mode: "DAY",
    label: "Ca ngày",
    startMinute: 6 * 60,
    endMinute: 14 * 60,
    windowLabel: "06:00 – 14:00",
    releaseMinute: 10 * 60,
    releaseLabel: "10:00",
    ot2StartMinute: 14 * 60,
    ot4StartMinute: 14 * 60,
    overnight: false,
  },
  NIGHT: {
    mode: "NIGHT",
    label: "Ca đêm",
    startMinute: 22 * 60,
    endMinute: 6 * 60,
    windowLabel: "22:00 – 06:00 (+1)",
    releaseMinute: 5 * 60,
    releaseLabel: "05:00",
    ot2StartMinute: 20 * 60,
    ot4StartMinute: 18 * 60,
    overnight: true,
  },
};

export const SYSTEM_SETTING_ID = "00000000-0000-0000-0000-000000000001";

export function getShiftDefinition(mode: ShiftMode): ShiftDefinition {
  return SHIFTS[mode];
}

export function clockLabel(minute: number): string {
  const normalized = ((minute % 1440) + 1440) % 1440;
  return `${String(Math.floor(normalized / 60)).padStart(2, "0")}:${String(normalized % 60).padStart(2, "0")}`;
}

export type ShiftInfo = {
  mode: ShiftMode;
  label: string;
  startMinute: number;
  endMinute: number;
  windowLabel: string;
  releaseMinute: number;
  releaseLabel: string;
  ot2StartMinute: number;
  ot4StartMinute: number;
};

export function shiftInfo(mode: ShiftMode, releaseMinute?: number): ShiftInfo {
  const shift = getShiftDefinition(mode);
  const configuredRelease = releaseMinute ?? shift.releaseMinute;
  return {
    mode,
    label: shift.label,
    startMinute: shift.startMinute,
    endMinute: shift.endMinute,
    windowLabel: shift.windowLabel,
    releaseMinute: configuredRelease,
    releaseLabel: clockLabel(configuredRelease),
    ot2StartMinute: shift.ot2StartMinute,
    ot4StartMinute: shift.ot4StartMinute,
  };
}
