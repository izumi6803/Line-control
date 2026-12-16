import { prisma } from "@/lib/prisma";
import type { ShiftMode } from "@/lib/shift";
import { getOtReleaseState, type OtReleaseState } from "@/lib/ot-window";
import {
  clockLabel,
  getShiftDefinition,
  SHIFTS,
  SYSTEM_SETTING_ID,
  type ShiftDefinition,
} from "@/lib/shift";
import { addDays, dateOnlyString } from "@/lib/date";
import { assertAdmin } from "@/lib/permissions";
import type { SessionUser } from "@/lib/auth";
import { writeAudit } from "./audit";
import { syncLineOtForDate } from "./ot-sync.service";

export type ShiftSettings = {
  shiftMode: ShiftMode;
  dayReleaseMinute: number;
  nightReleaseMinute: number;
};

const DEFAULT_SHIFT_SETTINGS: ShiftSettings = {
  shiftMode: "DAY",
  dayReleaseMinute: SHIFTS.DAY.releaseMinute,
  nightReleaseMinute: SHIFTS.NIGHT.releaseMinute,
};

export async function getShiftSettings(): Promise<ShiftSettings> {
  const row = await prisma.systemSetting.findUnique({
    where: { id: SYSTEM_SETTING_ID },
    select: {
      shiftMode: true,
      dayReleaseMinute: true,
      nightReleaseMinute: true,
    },
  });
  return row ?? DEFAULT_SHIFT_SETTINGS;
}

export async function getShiftMode(): Promise<ShiftMode> {
  return (await getShiftSettings()).shiftMode;
}

export type CurrentShift = {
  mode: ShiftMode;
  shift: ShiftDefinition;
  release: OtReleaseState;
  releaseMinute: number;
};

export async function getCurrentShift(now = new Date()): Promise<CurrentShift> {
  const settings = await getShiftSettings();
  const mode = settings.shiftMode;
  const releaseMinute =
    mode === "DAY" ? settings.dayReleaseMinute : settings.nightReleaseMinute;
  const shift: ShiftDefinition = {
    ...getShiftDefinition(mode),
    releaseMinute,
    releaseLabel: clockLabel(releaseMinute),
  };
  const release = getOtReleaseState(now, mode, releaseMinute);

  // Before the configured release time, a night shift still belongs to the
  // previous operational date. At release time the next date becomes active.
  if (mode === "NIGHT" && release.minutes < settings.nightReleaseMinute) {
    const previousDate = addDays(release.today, -1);
    return {
      mode,
      shift,
      releaseMinute,
      release: {
        ...release,
        today: previousDate,
        todayString: dateOnlyString(previousDate),
        released: true,
      },
    };
  }

  return { mode, shift, release, releaseMinute };
}

export async function getCurrentReleaseState(now = new Date()): Promise<OtReleaseState> {
  return (await getCurrentShift(now)).release;
}

export async function setShiftMode(
  user: SessionUser,
  mode: ShiftMode,
  now = new Date(),
): Promise<{ mode: ShiftMode; updatedPlans: number }> {
  assertAdmin(user);
  const settings = await getShiftSettings();
  const releaseMinute =
    mode === "DAY" ? settings.dayReleaseMinute : settings.nightReleaseMinute;
  const shift: ShiftDefinition = {
    ...getShiftDefinition(mode),
    releaseMinute,
    releaseLabel: clockLabel(releaseMinute),
  };
  const rawRelease = getOtReleaseState(now, mode, releaseMinute);
  const today =
    mode === "NIGHT" && rawRelease.minutes < settings.nightReleaseMinute
      ? addDays(rawRelease.today, -1)
      : rawRelease.today;
  const release = {
    ...rawRelease,
    today,
    todayString: dateOnlyString(today),
  };

  const result = await prisma.$transaction(async (tx) => {
    const setting = await tx.systemSetting.upsert({
      where: { id: SYSTEM_SETTING_ID },
      create: {
        id: SYSTEM_SETTING_ID,
        shiftMode: mode,
        dayReleaseMinute: settings.dayReleaseMinute,
        nightReleaseMinute: settings.nightReleaseMinute,
        updatedById: user.id,
      },
      update: { shiftMode: mode, updatedById: user.id },
    });

    const plans = await tx.dailyOtPlan.findMany({
      where: { workDate: today, plannedMinutes: { gt: 0 } },
      select: { id: true, lineId: true, plannedMinutes: true },
    });

    for (const plan of plans) {
      const startMinute =
        plan.plannedMinutes >= 240 ? shift.ot4StartMinute : shift.ot2StartMinute;
      await tx.dailyOtPlan.update({
        where: { id: plan.id },
        data: { startMinute },
      });
    }

    await writeAudit(tx, {
      actorId: user.id,
      action: "SHIFT_MODE_CHANGED",
      entityType: "SYSTEM_SETTING",
      entityId: setting.id,
      metadata: {
        mode,
        workDate: release.todayString,
        updatedPlans: plans.length,
        window: shift.windowLabel,
        releaseLabel: shift.releaseLabel,
      },
    });

    return { plans, updatedPlans: plans.length };
  });

  for (const plan of result.plans) {
    try {
      await syncLineOtForDate(plan.lineId, today, user.id);
    } catch (cause) {
      console.error("[shift] OT sync failed after shift switch", cause);
    }
  }

  return { mode, updatedPlans: result.updatedPlans };
}

export async function setOtReleaseTimes(
  user: SessionUser,
  input: { dayReleaseMinute: number; nightReleaseMinute: number },
): Promise<ShiftSettings> {
  assertAdmin(user);
  const settings = await getShiftSettings();

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.systemSetting.upsert({
      where: { id: SYSTEM_SETTING_ID },
      create: {
        id: SYSTEM_SETTING_ID,
        shiftMode: settings.shiftMode,
        dayReleaseMinute: input.dayReleaseMinute,
        nightReleaseMinute: input.nightReleaseMinute,
        updatedById: user.id,
      },
      update: {
        dayReleaseMinute: input.dayReleaseMinute,
        nightReleaseMinute: input.nightReleaseMinute,
        updatedById: user.id,
      },
    });

    await writeAudit(tx, {
      actorId: user.id,
      action: "OT_RELEASE_TIME_CHANGED",
      entityType: "SYSTEM_SETTING",
      entityId: row.id,
      metadata: {
        dayReleaseMinute: input.dayReleaseMinute,
        nightReleaseMinute: input.nightReleaseMinute,
        dayReleaseLabel: clockLabel(input.dayReleaseMinute),
        nightReleaseLabel: clockLabel(input.nightReleaseMinute),
      },
    });

    return row;
  });

  return {
    shiftMode: updated.shiftMode,
    dayReleaseMinute: updated.dayReleaseMinute,
    nightReleaseMinute: updated.nightReleaseMinute,
  };
}

export { SHIFTS };
