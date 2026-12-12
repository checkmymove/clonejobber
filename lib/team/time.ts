// Time tracking and Today's appointments rules (Jobber Timesheets + Home).
// Pure functions so unit tests can import them without a database.
import { isIsoDate, minutesFromClock, pad2 } from "../schedule/dates";

export type AppointmentStatus = "overdue" | "active" | "remaining" | "completed";

export const APPOINTMENT_GROUPS: { key: AppointmentStatus; label: string }[] = [
  { key: "overdue", label: "Overdue" },
  { key: "active", label: "Active" },
  { key: "remaining", label: "Remaining" },
  { key: "completed", label: "Completed" },
];

/** Jobber's employee clock: 00:00:00. */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}`;
}

/** Timesheet duration in hours and minutes: "2h 05m", "45m". */
export function formatHoursMinutes(seconds: number): string {
  const minutes = Math.max(0, Math.round(seconds / 60));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${pad2(m)}m` : `${m}m`;
}

/** Seconds logged by one entry; a running entry counts up to `now`. */
export function entrySeconds(startedAt: string | Date, endedAt: string | Date | null, now: Date): number {
  const start = new Date(startedAt).getTime();
  const end = endedAt ? new Date(endedAt).getTime() : now.getTime();
  return Math.max(0, Math.floor((end - start) / 1000));
}

/** What one entry paid, in pence: hourly rate (pounds) × hours worked, to the penny. */
export function entryPrice(seconds: number, hourlyRate: number): number {
  if (!Number.isFinite(hourlyRate) || hourlyRate <= 0 || seconds <= 0) return 0;
  return Math.round((hourlyRate * 100 * seconds) / 3600);
}

/**
 * A stopped clock pays to the nearest half hour: 2h20 → 2h30, 2h45 → 3h00 (a tie goes
 * up), 2h14 → 2h00, under 15 minutes → 0. Same rule as public.clock_out_at in the database.
 */
export function roundToHalfHour(seconds: number): number {
  return Math.round(Math.max(0, seconds) / 1800) * 1800;
}

/** Drops the loose minutes of a duration: 7h05 → 7h00. Under an hour stays as it is. */
export function roundDownToHour(minutes: number): number {
  return minutes >= 60 ? Math.floor(minutes / 60) * 60 : minutes;
}

/** Admin's edit of a finished entry's duration, in whole minutes (1 minute to 24 hours). */
export function parseDuration(
  hours: string,
  minutes: string,
): { ok: true; minutes: number } | { ok: false; message: string } {
  const h = hours.trim() ? Number(hours) : 0;
  const m = minutes.trim() ? Number(minutes) : 0;
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || m < 0 || m > 59 || h > 24) {
    return { ok: false, message: "Enter hours (0–24) and minutes (0–59)." };
  }
  const total = h * 60 + m;
  if (total < 1) return { ok: false, message: "A duration must be at least 1 minute." };
  if (total > 24 * 60) return { ok: false, message: "An entry can't be longer than 24 hours." };
  return { ok: true, minutes: total };
}

/**
 * Jobber's appointment buckets for today:
 * completed when marked done; active while someone is clocked in on it or the
 * clock is inside its window; overdue once its end time has passed; else remaining.
 * Anytime items are never overdue during the day.
 */
export function appointmentStatus(
  item: { done: boolean; anytime: boolean; start: string; end: string; running: boolean },
  nowClock: string,
): AppointmentStatus {
  if (item.done) return "completed";
  if (item.running) return "active";
  if (item.anytime) return "remaining";
  const now = minutesFromClock(nowClock);
  const start = minutesFromClock(item.start);
  const end = minutesFromClock(item.end);
  if (now == null || start == null) return "remaining";
  if (end != null && end > start && now >= end) return "overdue";
  if (now >= start && (end == null || end <= start || now < end)) return "active";
  return "remaining";
}

/**
 * The same buckets for any day of the dashboard's date picker: a past day's open
 * visits are overdue, a future day's are still to come, and today follows the clock.
 */
export function appointmentStatusOn(
  item: { done: boolean; anytime: boolean; start: string; end: string; running: boolean },
  nowClock: string,
  day: string,
  today: string,
): AppointmentStatus {
  if (item.done) return "completed";
  if (day < today) return "overdue";
  if (day > today) return "remaining";
  return appointmentStatus(item, nowClock);
}

/** Timesheet hours as the weekly grid shows them: 27000 s → "7.5", 0 → "". */
export function hoursDecimal(seconds: number): string {
  const hours = Math.round((Math.max(0, seconds) / 3600) * 10) / 10;
  return hours > 0 ? (Number.isInteger(hours) ? `${hours}.0` : String(hours)) : "";
}

/** Share of a job's value for one of its visits, in pence, so a day never counts a job twice. */
export function visitShare(jobTotal: number, visitCount: number): number {
  return visitCount > 0 ? Math.round(jobTotal / visitCount) : jobTotal;
}

export type ManualEntryInput = {
  date: string;
  start: string;
  end: string;
  hours: string;
  minutes: string;
};

/**
 * Jobber's "Create Timesheet Entry": a start date and time, then either an end
 * time or a duration in hours and minutes. Returns the London wall-clock start
 * and the duration in minutes.
 */
export function parseManualEntry(
  input: ManualEntryInput,
): { ok: true; date: string; start: string; minutes: number } | { ok: false; message: string } {
  if (!isIsoDate(input.date)) return { ok: false, message: "Choose a valid date." };
  const start = minutesFromClock(input.start);
  if (start == null || !/^\d{1,2}:\d{2}$/.test(input.start.trim())) {
    return { ok: false, message: "Enter a start time." };
  }
  const startClock = `${pad2(Math.floor(start / 60))}:${pad2(start % 60)}`;

  if (input.end.trim()) {
    const end = minutesFromClock(input.end);
    if (end == null) return { ok: false, message: "Enter a valid end time." };
    if (end <= start) return { ok: false, message: "End time must be after the start time." };
    return { ok: true, date: input.date, start: startClock, minutes: end - start };
  }

  const h = input.hours.trim() ? Number(input.hours) : 0;
  const m = input.minutes.trim() ? Number(input.minutes) : 0;
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || m < 0 || m > 59 || h > 24) {
    return { ok: false, message: "Enter hours (0–24) and minutes (0–59)." };
  }
  const minutes = h * 60 + m;
  if (minutes === 0) return { ok: false, message: "Enter an end time or a duration." };
  if (minutes > 24 * 60) return { ok: false, message: "An entry can't be longer than 24 hours." };
  return { ok: true, date: input.date, start: startClock, minutes };
}

export type EntryTimingInput = {
  date: string;
  start: string;
  hours: string;
  minutes: string;
  /** The entry's clock keeps running: only its start changes. */
  keepRunning: boolean;
};

/** Edited times of an existing entry: London start plus a duration (null while it keeps running). */
export function parseEntryTiming(
  input: EntryTimingInput,
): { ok: true; date: string; start: string; minutes: number | null } | { ok: false; message: string } {
  if (!isIsoDate(input.date)) return { ok: false, message: "Choose a valid date." };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.start)) return { ok: false, message: "Enter a start time." };
  if (input.keepRunning) return { ok: true, date: input.date, start: input.start, minutes: null };
  const duration = parseDuration(input.hours, input.minutes);
  if (duration.ok === false) return duration;
  return { ok: true, date: input.date, start: input.start, minutes: duration.minutes };
}

/** Initials for an avatar: "Fabiano da Silva Ribeiro" → "FR". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter((p) => /^[A-Za-zÀ-ÿ]/.test(p) && p.length > 2);
  const words = parts.length > 0 ? parts : name.trim().split(/\s+/);
  const first = words[0]?.[0] ?? "";
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (first + last).toUpperCase();
}
