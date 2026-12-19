import Link from "next/link";
import { DashCard } from "@/components/dashboard/kit";
import { TimesheetBoard, type BoardPerson } from "@/components/timesheets/timesheet-board";
import { TimesheetHeader } from "@/components/timesheets/timesheet-header";
import { COMPANY_SLUG } from "@/lib/company";
import { formatGBP, todayLondonInput } from "@/lib/format";
import { addDays, isIsoDate } from "@/lib/schedule/dates";
import { getScheduledVisits, getSheetEntries, getTimesheetSettings } from "@/lib/team/timesheets";
import { formatDuration, jobRef, weekDaysFrom } from "@/lib/team/time";

export const dynamic = "force-dynamic";

type Params = { view?: string; date?: string; week?: string; team?: string };

const longDay = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const at = (iso: string) => new Date(`${iso}T12:00:00Z`);

/** "14 – 20 Dec 2026", or "28 Dec – 3 Jan 2027" across months. */
function weekLabel(first: string, last: string): string {
  const a = at(first);
  const b = at(last);
  const year = b.getUTCFullYear();
  return a.getUTCMonth() === b.getUTCMonth()
    ? `${a.getUTCDate()} – ${dayMonth.format(b)} ${year}`
    : `${dayMonth.format(a)} – ${dayMonth.format(b)} ${year}`;
}

export default async function TimesheetsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const today = todayLondonInput();
  const settings = await getTimesheetSettings(COMPANY_SLUG);
  // ?week= is the older link (Finance › Spending): it opens that week.
  const view: "day" | "week" = sp.view === "week" || (!sp.view && sp.week) ? "week" : "day";
  const date = [sp.date, sp.week].find((d): d is string => Boolean(d && isIsoDate(d))) ?? today;
  const days = view === "day" ? [date] : weekDaysFrom(date, settings.weekStartDay);
  const [{ entries, team }, visits] = await Promise.all([
    getSheetEntries(COMPANY_SLUG, days[0], days[days.length - 1]),
    getScheduledVisits(COMPANY_SLUG, days[0], days[days.length - 1]),
  ]);

  const selectedTeam = (sp.team ?? "").split(",").filter((id) => team.some((m) => m.id === id));
  // Active people always; someone who left the team only when they logged time in this period.
  const shown = team.filter(
    (m) =>
      (m.active || entries.some((e) => e.memberId === m.id)) &&
      (selectedTeam.length === 0 || selectedTeam.includes(m.id)),
  );
  const people: BoardPerson[] = shown.map((m) => {
    const mine = entries.filter((e) => e.memberId === m.id);
    return {
      id: m.id,
      name: m.name,
      running: mine.some((e) => !e.endedAt),
      entries: mine,
      visits: visits.filter((v) => v.memberIds.includes(m.id)),
    };
  });
  const unassigned = selectedTeam.length ? [] : visits.filter((v) => v.memberIds.length === 0);
  const visible = people.flatMap((p) => p.entries);
  const seconds = visible.reduce((s, e) => s + e.seconds, 0);
  const pay = visible.reduce((s, e) => s + e.price, 0);
  const waiting = visible.filter((e) => e.endedAt && !e.approved).reduce((s, e) => s + e.seconds, 0);

  const teamParam = selectedTeam.length ? `&team=${selectedTeam.join(",")}` : "";
  const href = (v: "day" | "week", d: string) => `/horas?view=${v}&date=${d}${teamParam}`;
  const step = view === "day" ? 1 : 7;
  const label = view === "day" ? longDay.format(at(date)) : weekLabel(days[0], days[6]);
  const period = view === "day" ? (date === today ? "Today" : dayMonth.format(at(date))) : today >= days[0] && today <= days[6] ? "This week" : "Week";

  return (
    <div>
      <TimesheetHeader tab="sheets" settings={settings} />

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <DashCard className="p-4">
          <p className="text-sm text-ink-soft">Tracked time · {period}</p>
          <p className="mt-1 text-[28px] font-bold leading-none tracking-tight text-ink">{seconds ? formatDuration(seconds, settings.durationFormat) : "0h"}</p>
        </DashCard>
        <DashCard className="p-4">
          <p className="text-sm text-ink-soft">Labour to pay · {period}</p>
          <p className="mt-1 text-[28px] font-bold leading-none tracking-tight text-ink">{formatGBP(pay)}</p>
        </DashCard>
        <DashCard className="p-4">
          <p className="text-sm text-ink-soft">Awaiting approval · {period}</p>
          <p className="mt-1 text-[28px] font-bold leading-none tracking-tight text-ink">{waiting ? formatDuration(waiting, settings.durationFormat) : "0h"}</p>
        </DashCard>
      </div>

      <TimesheetBoard
        view={view}
        date={date}
        label={label}
        days={days}
        today={today}
        links={{
          prev: href(view, addDays(date, -step)),
          next: href(view, addDays(date, step)),
          today: href(view, today),
          day: href("day", view === "week" && !(date >= days[0] && date <= days[6]) ? days[0] : date),
          week: href("week", date),
        }}
        people={people}
        team={team.filter((m) => m.active).map((m) => ({ id: m.id, name: m.name, hourly_rate: m.hourly_rate }))}
        selectedTeam={selectedTeam}
        format={settings.durationFormat}
        dateHref={`/horas?view=${view}&date={date}${teamParam}`}
        dayHref="/horas?view=day&date={date}&team={team}"
      />

      {unassigned.length ? (
        <div className="mt-4 rounded-2xl border border-dashed border-line bg-card p-4">
          <p className="text-sm font-bold text-ink">Unassigned visits · {unassigned.length}</p>
          <p className="mb-2 text-xs text-ink-mute">Nobody is assigned yet, so they don&rsquo;t show under a person. Open the job to assign the team.</p>
          <ul className="divide-y divide-line text-sm">
            {unassigned.map((v) => (
              <li key={v.visitId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <Link href={`/servicos/${v.jobId}`} className="font-semibold text-ink underline underline-offset-2 hover:text-[#1d4ed8]">
                  {v.jobTitle} ({jobRef(v.jobNumber)})
                </Link>
                <span className="text-ink-soft">
                  {v.clientName ? `${v.clientName} · ` : ""}
                  {dayMonth.format(at(v.date))} · {v.anytime ? "Anytime" : `${v.start}${v.end ? ` - ${v.end}` : ""}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
