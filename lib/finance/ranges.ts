// Date ranges of the Finance filters. Pure: client-safe and testable.
// The Expenses tab offers the presets of Jobber's Payouts "Date range" picker, plus a custom
// range; Payments keeps its own shorter list. Dates are London calendar days (YYYY-MM-DD).

export const DATE_RANGE_PRESETS = [
  { value: "last_week", label: "Last week" },
  { value: "30d", label: "Last 30 days" },
  { value: "last_month", label: "Last month" },
  { value: "month", label: "This month" },
  { value: "year", label: "This year" },
  { value: "12m", label: "Last 12 months" },
] as const;

/** Timesheets' Date filter: no choice is the week with its arrows, as before. */
export const TIMESHEET_RANGE_PRESETS = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "7d", label: "Last 7 days" },
  { value: "14d", label: "Last 14 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "month", label: "This month" },
  { value: "last_month", label: "Last month" },
] as const;

const LABELS: Record<string, string> = Object.fromEntries(
  [...DATE_RANGE_PRESETS, ...TIMESHEET_RANGE_PRESETS].map((p) => [p.value, p.label]),
);

/** The Payments tab's Date filter, as it was before Finance. */
export const PAYMENT_RANGE_OPTIONS = [
  { value: "30d", label: "Last 30 days" },
  { value: "month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "year", label: "This year" },
] as const;

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDay(value: string | undefined | null): value is string {
  if (!value || !ISO.test(value)) return false;
  const d = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function shift(day: string, days: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/**
 * First and last day of a range, both included; null means no date filter.
 * `custom` uses from/to (either may be left open; swapped if given the wrong way round).
 */
export function rangeBounds(
  range: string | undefined,
  today: string,
  custom: { from?: string; to?: string } = {},
): [string, string] | null {
  const [y, m] = today.split("-").map(Number);
  switch (range) {
    case "today":
      return [today, today];
    case "yesterday":
      return [shift(today, -1), shift(today, -1)];
    case "7d":
      return [shift(today, -6), today];
    case "14d":
      return [shift(today, -13), today];
    case "last_week": {
      // Monday to Sunday of the week before this one.
      const weekday = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7;
      const monday = shift(today, -weekday - 7);
      return [monday, shift(monday, 6)];
    }
    case "30d":
      return [shift(today, -29), today];
    case "month":
      return [`${y}-${pad(m)}-01`, `${y}-${pad(m)}-${pad(lastDay(y, m))}`];
    case "last_month": {
      const yy = m === 1 ? y - 1 : y;
      const mm = m === 1 ? 12 : m - 1;
      return [`${yy}-${pad(mm)}-01`, `${yy}-${pad(mm)}-${pad(lastDay(yy, mm))}`];
    }
    case "year":
      return [`${y}-01-01`, `${y}-12-31`];
    case "12m": {
      const start = new Date(Date.UTC(y - 1, m - 1, 1));
      start.setUTCMonth(start.getUTCMonth() + 1);
      return [start.toISOString().slice(0, 10), today];
    }
    case "custom": {
      const from = isIsoDay(custom.from) ? custom.from : null;
      const to = isIsoDay(custom.to) ? custom.to : null;
      if (!from && !to) return null;
      const a = from ?? "1900-01-01";
      const b = to ?? "2999-12-31";
      return a <= b ? [a, b] : [b, a];
    }
    default:
      return null;
  }
}

const short = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const dayLabel = (iso: string) => short.format(new Date(`${iso}T12:00:00Z`));

/** What the Date pill and the boxes show for a range: "This month", "1 Dec 2026 – 17 Dec 2026". */
export function rangeLabel(range: string | undefined, custom: { from?: string; to?: string } = {}): string {
  if (range === "custom") {
    const from = isIsoDay(custom.from) ? dayLabel(custom.from) : null;
    const to = isIsoDay(custom.to) ? dayLabel(custom.to) : null;
    if (from && to) return `${from} – ${to}`;
    if (from) return `From ${from}`;
    if (to) return `Until ${to}`;
    return "All";
  }
  return (range && LABELS[range]) || "All";
}

/** Previous period of the same length, for the trend next to a total. */
export function previousBounds(bounds: [string, string]): [string, string] {
  const days = Math.round((Date.parse(`${bounds[1]}T12:00:00Z`) - Date.parse(`${bounds[0]}T12:00:00Z`)) / 86_400_000) + 1;
  return [shift(bounds[0], -days), shift(bounds[0], -1)];
}

/** Every day from `from` to `to`, both included (empty when to < from). */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 4000; d = shift(d, 1)) out.push(d);
  return out;
}
