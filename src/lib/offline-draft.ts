"use client";

export type AttendanceDraftPayload = {
  records: { employeeId: string; status: string; note: string }[];
};

export type AttendanceDraft = {
  sessionId: string;
  payload: AttendanceDraftPayload;
  savedAt: string;
};

const KEY = "lc_attendance_drafts_v1";

function readAll(): Record<string, AttendanceDraft> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Record<string, AttendanceDraft>) : {};
  } catch {
    return {};
  }
}

function writeAll(drafts: Record<string, AttendanceDraft>) {
  window.localStorage.setItem(KEY, JSON.stringify(drafts));
}

export function queueAttendanceDraft(sessionId: string, payload: AttendanceDraftPayload) {
  const drafts = readAll();
  drafts[sessionId] = { sessionId, payload, savedAt: new Date().toISOString() };
  writeAll(drafts);
}

export function getAttendanceDraft(sessionId: string): AttendanceDraft | null {
  return readAll()[sessionId] ?? null;
}

export function removeAttendanceDraft(sessionId: string) {
  const drafts = readAll();
  delete drafts[sessionId];
  writeAll(drafts);
}
