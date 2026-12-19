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

// ---------------------------------------------------------------- Timesheets page

export type DurationFormat = "hours_minutes" | "decimal";

/** Jobber Timesheets › Settings › Display: "8h 15m" or "8.25 hrs". Zero is "-". */
export function formatDuration(seconds: number, format: DurationFormat = "hours_minutes"): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s === 0) return "-";
  if (format === "decimal") return `${(Math.round((s / 3600) * 100) / 100).toFixed(2)} hrs`;
  const minutes = Math.floor(s / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/** Approve timesheets and Confirm payroll show hours as a clock total: 683100 s → "189:45". */
export function formatHoursClock(seconds: number): string {
  const minutes = Math.floor(Math.max(0, seconds) / 60);
  return `${Math.floor(minutes / 60)}:${pad2(minutes % 60)}`;
}

/** Jobber flags a person's day ABNORMALLY_HIGH above 9 hours (8h30 normal, 9h30 flagged). */
export const ABNORMAL_DAY_SECONDS = 9 * 3600;
export function isAbnormalDay(seconds: number): boolean {
  return seconds > ABNORMAL_DAY_SECONDS;
}

/** First day of the week holding `iso`, for a week that starts on `startDay` (0 = Sunday … 6 = Saturday). */
export function weekStartOn(iso: string, startDay: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const back = (dow - startDay + 7) % 7;
  const t = new Date(Date.UTC(y, m - 1, d - back));
  return t.toISOString().slice(0, 10);
}

/** The seven days of that week. */
export function weekDaysFrom(iso: string, startDay: number): string[] {
  const first = weekStartOn(iso, startDay);
  const [y, m, d] = first.split("-").map(Number);
  return Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(y, m - 1, d + i)).toISOString().slice(0, 10));
}

/** Jobber approves at most three months of hours at once, counted from the oldest day waiting. */
export function approvalLimit(oldestDay: string): string {
  const [y, m, d] = oldestDay.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + 3, d));
  return t.toISOString().slice(0, 10);
}

/** "Approve to" when the page opens: today, or the three-month limit when hours waited longer. */
export function defaultApproveTo(oldestDay: string | null, today: string): string {
  if (!oldestDay) return today;
  const limit = approvalLimit(oldestDay);
  return limit < today ? limit : today;
}

export type DayHours = { day: string; seconds: number };

/**
 * Days listed under a week label, as Approve timesheets and payroll show them:
 * the label is the first listed day of each week ("Nov 8").
 */
export function groupDaysByWeek<T extends DayHours>(days: T[], startDay: number): { week: string; days: T[] }[] {
  const out: { week: string; days: T[] }[] = [];
  for (const d of [...days].sort((a, b) => a.day.localeCompare(b.day))) {
    const week = weekStartOn(d.day, startDay);
    const last = out[out.length - 1];
    if (last && weekStartOn(last.days[0].day, startDay) === week) last.days.push(d);
    else out.push({ week: d.day, days: [d] });
  }
  return out;
}

/** Seconds of the days up to and including `until`. */
export function secondsUntil(days: DayHours[], until: string): number {
  return days.filter((d) => d.day <= until).reduce((s, d) => s + d.seconds, 0);
}

export const TIME_CATEGORIES = [
  { key: "general", label: "General" },
  { key: "travel", label: "Travel" },
  { key: "break", label: "Break" },
  { key: "office", label: "Office" },
] as const;
export type TimeCategory = (typeof TIME_CATEGORIES)[number]["key"];

export function isTimeCategory(value: string): value is TimeCategory {
  return TIME_CATEGORIES.some((c) => c.key === value);
}

export function categoryLabel(value: string): string {
  return TIME_CATEGORIES.find((c) => c.key === value)?.label ?? "General";
}

/** Job number as a label: Jobber's "#837", or our own "JOB-0008" as it is. */
export function jobRef(number: string | null | undefined): string {
  const n = (number ?? "").trim();
  return /^\d+$/.test(n) ? `#${n}` : n;
}
