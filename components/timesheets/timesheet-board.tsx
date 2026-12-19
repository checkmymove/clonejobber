"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CalendarClock, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, Minus, Plus } from "lucide-react";
import { openPicker } from "@/components/date-field";
import { LabourEntryDialog, type EditableEntry } from "@/components/team/labour-entry-dialog";
import { Avatar } from "@/components/team/team-ui";
import { AddEntryDialog, ClockInDialog } from "@/components/timesheets/entry-dialogs";
import { startNavigationProgress } from "@/components/navigation-progress";
import { cn } from "@/lib/cn";
import { formatGBP } from "@/lib/format";
import { clockInAction, clockOutAction } from "@/lib/team/actions";
import type { ScheduledVisit, SheetEntry } from "@/lib/team/timesheets";
import { categoryLabel, formatDuration, isAbnormalDay, jobRef, type DurationFormat } from "@/lib/team/time";

const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const weekdayDay = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", timeZone: "UTC" });

export type BoardPerson = {
  id: string;
  name: string;
  running: boolean;
  entries: SheetEntry[];
  /** Visits assigned to the person in the period. */
  visits: ScheduledVisit[];
};

/** The person's visits with no time logged on them yet. */
function waitingVisits(p: BoardPerson): ScheduledVisit[] {
  return p.visits.filter((v) => !p.entries.some((e) => e.visitId === v.visitId));
}

function windowLabel(v: ScheduledVisit): string {
  return v.anytime ? "Anytime" : `${v.start}${v.end ? ` - ${v.end}` : ""}`;
}

type AddState = { memberId: string; date: string; visit?: { jobId: string; visitId: string; start: string; end: string } | null };
type TeamOption = { id: string; name: string; hourly_rate?: number };

type Links = { prev: string; next: string; today: string; day: string; week: string };

function editable(e: SheetEntry): EditableEntry {
  return {
    id: e.id,
    member_id: e.memberId,
    member_name: e.memberName,
    job_id: e.jobId,
    visit_id: e.visitId,
    category: e.category,
    notes: e.notes,
    started_at: e.startedAt,
    ended_at: e.endedAt,
    seconds: e.seconds,
    hourly_rate: e.hourlyRate,
  };
}

function jobLabel(e: SheetEntry): string {
  return e.jobId ? `${e.jobTitle} (${jobRef(e.jobNumber)})` : categoryLabel(e.category);
}

function EntryStatus({ e }: { e: SheetEntry }) {
  if (e.paid) return <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">Paid</span>;
  if (e.approved)
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
        <Check size={11} /> Approved
      </span>
    );
  return null;
}

/** Jobber Timesheets page: Day and Week views, one block per team member. */
export function TimesheetBoard({
  view,
  date,
  label,
  days,
  today,
  links,
  people,
  team,
  selectedTeam,
  format,
  dateHref,
  dayHref,
}: {
  view: "day" | "week";
  date: string;
  label: string;
  days: string[];
  today: string;
  links: Links;
  people: BoardPerson[];
  team: TeamOption[];
  selectedTeam: string[];
  format: DurationFormat;
  /** This view on another date: "{date}" is replaced. */
  dateHref: string;
  /** Day view of one person: "{date}" and "{team}" are replaced. */
  dayHref: string;
}) {
  const router = useRouter();
  // Day view opens the people who have time or visits that day.
  const [open, setOpen] = useState<Set<string>>(
    () => new Set(view === "day" ? people.filter((p) => p.entries.length || p.visits.length).map((p) => p.id) : []),
  );
  const [editing, setEditing] = useState<SheetEntry | null>(null);
  const [adding, setAdding] = useState<AddState | null>(null);
  const [clockingIn, setClockingIn] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const allOpen = people.length > 0 && people.every((p) => open.has(p.id));

  const toggle = (id: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const go = (href: string) => {
    startNavigationProgress(href);
    router.push(href);
  };

  const clockOut = async (memberId: string) => {
    setBusy(memberId);
    await clockOutAction(memberId);
    setBusy(null);
    router.refresh();
  };

  /** Clock in straight on a scheduled visit (today only). */
  const clockInVisit = async (memberId: string, visitId: string) => {
    setBusy(memberId);
    await clockInAction(memberId, visitId);
    setBusy(null);
    router.refresh();
  };

  const seg = "h-10 px-4 text-sm font-semibold";
  const navBtn = "grid h-10 w-10 place-items-center rounded-xl border border-line bg-white text-ink hover:bg-cream";

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Link href={links.prev} aria-label={view === "day" ? "Previous day" : "Previous week"} className={navBtn}>
          <ChevronLeft size={18} />
        </Link>
        <label className="relative flex h-10 min-w-[230px] cursor-pointer items-center justify-center rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink hover:bg-cream">
          {label}
          <input
            type="date"
            aria-label="Choose a date"
            value={date}
            onClick={openPicker}
            onChange={(e) => e.target.value && go(dateHref.replace("{date}", e.target.value))}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
        <Link href={links.next} aria-label={view === "day" ? "Next day" : "Next week"} className={navBtn}>
          <ChevronRight size={18} />
        </Link>
        <Link href={links.today} className="flex h-10 items-center rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink hover:bg-cream">
          Today
        </Link>
        <div className="flex overflow-hidden rounded-xl border border-line bg-white">
          <Link href={links.day} className={cn(seg, "grid place-items-center", view === "day" ? "bg-accent/10 text-accent" : "text-ink-soft hover:bg-cream")}>
            Day
          </Link>
          <Link href={links.week} className={cn(seg, "grid place-items-center border-l border-line", view === "week" ? "bg-accent/10 text-accent" : "text-ink-soft hover:bg-cream")}>
            Week
          </Link>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOpen(allOpen ? new Set() : new Set(people.map((p) => p.id)))}
            className="flex h-10 items-center gap-1.5 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink hover:bg-cream"
          >
            {allOpen ? <Minus size={16} /> : <Plus size={16} />}
            {allOpen ? "Collapse all" : "Expand all"}
          </button>
          <TeamFilter team={team} selected={selectedTeam} onApply={(ids) => go(teamHref(ids))} />
        </div>
      </div>

      {view === "week" ? (
        <WeekGrid
          days={days}
          today={today}
          people={people}
          open={open}
          toggle={toggle}
          format={format}
          onEdit={setEditing}
          onAdd={(memberId) => setAdding({ memberId, date })}
          onAddVisit={(memberId, v) =>
            setAdding({ memberId, date: v.date, visit: { jobId: v.jobId, visitId: v.visitId, start: v.start, end: v.end } })
          }
          onDay={(memberId, d) => go(dayHref.replace("{date}", d).replace("{team}", memberId))}
        />
      ) : (
        <div className="space-y-3">
          {people.map((p) => {
            const total = p.entries.reduce((s, e) => s + e.seconds, 0);
            const pay = p.entries.reduce((s, e) => s + e.price, 0);
            const isOpen = open.has(p.id);
            return (
              <div key={p.id} className="overflow-hidden rounded-2xl border border-line bg-card shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
                <button
                  type="button"
                  onClick={() => toggle(p.id)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center gap-3 bg-[#f7f6f3] px-4 py-3.5 text-left hover:bg-[#f1efea]"
                >
                  <ChevronDown size={16} className={cn("text-ink-soft transition-transform", !isOpen && "-rotate-90")} />
                  <Avatar id={p.id} name={p.name} size={28} />
                  <span className="flex-1 font-semibold text-ink">
                    {p.name}
                    {p.visits.length ? (
                      <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 align-middle text-[11px] font-semibold text-sky-800">
                        <CalendarClock size={12} /> {p.visits.length} visit{p.visits.length === 1 ? "" : "s"}
                      </span>
                    ) : null}
                  </span>
                  {pay > 0 ? <span className="text-sm text-ink-mute">{formatGBP(pay)}</span> : null}
                  <span className={cn("flex items-center gap-1.5 font-bold tabular-nums", p.running ? "text-emerald-700" : "text-ink")}>
                    {p.running ? <span className="h-2 w-2 rounded-full bg-emerald-500" title="Clocked in" /> : null}
                    {isAbnormalDay(total) ? <AlertTriangle size={15} className="text-amber-500" aria-label="Unusually long day" /> : null}
                    {total > 0 ? formatDuration(total, format) : ""}
                  </span>
                </button>
                {isOpen ? (
                  <div className="border-t border-line">
                    {p.entries.length || waitingVisits(p).length ? (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[720px] text-left text-sm">
                          <thead>
                            <tr className="border-b border-line text-xs font-semibold text-ink-soft">
                              <th className="px-4 py-2.5">Title</th>
                              <th className="px-3 py-2.5">Notes</th>
                              <th className="px-3 py-2.5 text-right">Start time</th>
                              <th className="px-3 py-2.5 text-right">End time</th>
                              <th className="px-3 py-2.5 text-right">Duration</th>
                              <th className="px-4 py-2.5 text-right">Pay</th>
                            </tr>
                          </thead>
                          <tbody>
                            {p.entries.map((e) => (
                              <tr
                                key={e.id}
                                onClick={(ev) => {
                                  if (ev.target instanceof Element && ev.target.closest("a,button")) return;
                                  setEditing(e);
                                }}
                                className="cursor-pointer border-b border-line last:border-0 hover:bg-[#f7f8f8]"
                              >
                                <td className="px-4 py-3 align-top">
                                  {e.jobId ? (
                                    <Link href={`/servicos/${e.jobId}`} className="font-semibold text-ink underline underline-offset-2 hover:text-[#1d4ed8]">
                                      {jobLabel(e)}
                                    </Link>
                                  ) : (
                                    <span className="font-semibold text-ink">{jobLabel(e)}</span>
                                  )}
                                  {e.clientName ? <p className="text-xs text-ink-soft">{e.clientName}</p> : null}
                                  {e.scheduled ? <p className="text-xs text-ink-mute">Scheduled: {e.scheduled}</p> : null}
                                  <div className="mt-1 flex gap-1">
                                    <EntryStatus e={e} />
                                  </div>
                                </td>
                                <td className="max-w-[220px] px-3 py-3 align-top text-ink-soft">
                                  <span className="line-clamp-2">{e.notes || "-"}</span>
                                </td>
                                <td className="px-3 py-3 text-right align-top tabular-nums text-ink">{clock.format(new Date(e.startedAt))}</td>
                                <td className="px-3 py-3 text-right align-top tabular-nums text-ink">
                                  {e.endedAt ? clock.format(new Date(e.endedAt)) : <span className="font-semibold text-emerald-700">-</span>}
                                </td>
                                <td className={cn("px-3 py-3 text-right align-top font-semibold tabular-nums", e.endedAt ? "text-ink" : "text-emerald-700")}>
                                  {formatDuration(e.seconds, format)}
                                </td>
                                <td className="px-4 py-3 text-right align-top tabular-nums text-ink-soft">{e.endedAt ? formatGBP(e.price) : "—"}</td>
                              </tr>
                            ))}
                            {waitingVisits(p).map((v) => (
                              <tr key={v.visitId} className="border-b border-line bg-sky-50/40 last:border-0">
                                <td className="px-4 py-3 align-top">
                                  <Link href={`/servicos/${v.jobId}`} className="font-semibold text-ink underline underline-offset-2 hover:text-[#1d4ed8]">
                                    {v.jobTitle} ({jobRef(v.jobNumber)})
                                  </Link>
                                  {v.clientName ? <p className="text-xs text-ink-soft">{v.clientName}</p> : null}
                                  <p className="text-xs text-ink-mute">Scheduled: {windowLabel(v)}</p>
                                </td>
                                <td className="px-3 py-3 align-top text-ink-mute" colSpan={3}>
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-800">
                                    <CalendarClock size={13} /> {v.done ? "Visit completed, no time logged" : "Scheduled, no time logged yet"}
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-right align-top" colSpan={2}>
                                  <span className="inline-flex flex-wrap justify-end gap-1.5">
                                    {v.date === today && !v.done ? (
                                      <button
                                        type="button"
                                        disabled={busy === p.id}
                                        onClick={() => void clockInVisit(p.id, v.visitId)}
                                        className="h-8 rounded-lg bg-accent px-3 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
                                      >
                                        Clock in
                                      </button>
                                    ) : null}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setAdding({ memberId: p.id, date: v.date, visit: { jobId: v.jobId, visitId: v.visitId, start: v.start, end: v.end } })
                                      }
                                      className="h-8 rounded-lg border border-line bg-white px-3 text-xs font-semibold text-accent hover:bg-cream"
                                    >
                                      Add time
                                    </button>
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : null}
                    <div className="flex flex-wrap gap-2 px-4 py-3">
                      {p.running ? (
                        <button
                          type="button"
                          disabled={busy === p.id}
                          onClick={() => void clockOut(p.id)}
                          className="flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                        >
                          <Clock size={16} /> Clock out
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setClockingIn({ id: p.id, name: p.name })}
                          className="flex h-10 items-center gap-1.5 rounded-xl bg-accent px-4 text-sm font-semibold text-white hover:opacity-90"
                        >
                          <Clock size={16} /> Clock in
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setAdding({ memberId: p.id, date })}
                        className="flex h-10 items-center gap-1.5 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-accent hover:bg-cream"
                      >
                        <Plus size={16} /> Add entry
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {people.length === 0 ? (
        <p className="rounded-2xl border border-line bg-card px-4 py-8 text-center text-sm text-ink-soft">
          No team members. Add people in <Link href="/equipa" className="font-semibold text-[#1d4ed8] underline">Team</Link>.
        </p>
      ) : null}

      {editing ? (
        <LabourEntryDialog
          entry={editable(editing)}
          team={team}
          jobLabel={editing.jobId ? jobLabel(editing) : undefined}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {adding ? (
        <AddEntryDialog team={team} memberId={adding.memberId} date={adding.date} visit={adding.visit} onClose={() => setAdding(null)} />
      ) : null}
      {clockingIn ? <ClockInDialog member={clockingIn} date={today} onClose={() => setClockingIn(null)} /> : null}
    </div>
  );

  function teamHref(ids: string[]) {
    const url = new URL(view === "day" ? links.day : links.week, "http://x");
    if (ids.length) url.searchParams.set("team", ids.join(","));
    else url.searchParams.delete("team");
    return `${url.pathname}?${url.searchParams.toString()}`;
  }
}

/** Jobber's "Team | All" picker: tick people to show only them. */
function TeamFilter({ team, selected, onApply }: { team: TeamOption[]; selected: string[]; onApply: (ids: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>(selected);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => setPicked(selected), [selected]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const names = team.filter((m) => selected.includes(m.id)).map((m) => m.name.split(" ")[0]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex h-10 items-center gap-2 rounded-xl bg-[#eceae4] px-4 text-sm font-semibold text-ink hover:bg-[#e3e0d8]"
      >
        Team <span className="h-4 w-px bg-ink-mute/50" /> {names.length ? names.join(", ") : "All"}
      </button>
      {open ? (
        <div className="absolute right-0 z-30 mt-1 w-64 rounded-xl border border-line bg-white p-2 shadow-xl">
          {team.map((m) => (
            <label key={m.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-cream">
              <input
                type="checkbox"
                checked={picked.includes(m.id)}
                onChange={(e) => setPicked((p) => (e.target.checked ? [...p, m.id] : p.filter((id) => id !== m.id)))}
              />
              <Avatar id={m.id} name={m.name} size={22} />
              {m.name}
            </label>
          ))}
          <div className="mt-2 flex justify-between gap-2 border-t border-line pt-2">
            <button type="button" onClick={() => { setOpen(false); onApply([]); }} className="h-8 rounded-lg px-3 text-sm font-semibold text-ink-soft hover:bg-cream">
              Show all
            </button>
            <button type="button" onClick={() => { setOpen(false); onApply(picked); }} className="h-8 rounded-lg bg-[#13213d] px-3 text-sm font-semibold text-white">
              Apply
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

type Group = {
  key: string;
  /** Label source: an entry, or a visit when no time is logged on that job yet. */
  first: SheetEntry | null;
  visit: ScheduledVisit | null;
  perDay: SheetEntry[][];
  /** Visits without time, per day. */
  waiting: ScheduledVisit[][];
  total: number;
};

/** Jobber Week view: day totals per person; expanded, one row per job or category and a Tracked time row. */
function WeekGrid({
  days,
  today,
  people,
  open,
  toggle,
  format,
  onEdit,
  onAdd,
  onAddVisit,
  onDay,
}: {
  days: string[];
  today: string;
  people: BoardPerson[];
  open: Set<string>;
  toggle: (id: string) => void;
  format: DurationFormat;
  onEdit: (e: SheetEntry) => void;
  onAdd: (memberId: string) => void;
  onAddVisit: (memberId: string, v: ScheduledVisit) => void;
  onDay: (memberId: string, day: string) => void;
}) {
  const cols = { gridTemplateColumns: `minmax(220px,1.6fr) repeat(${days.length}, minmax(72px,1fr)) minmax(84px,1fr)` };
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[920px]">
        <div className="grid items-end px-4 pb-2 text-sm font-semibold text-ink" style={cols}>
          <span />
          {days.map((d) => (
            <span key={d} className={cn("text-right", d === today && "text-[#1d4ed8]")}>
              {weekdayDay.format(new Date(`${d}T12:00:00Z`))}
            </span>
          ))}
          <span className="text-right">Total</span>
        </div>
        <div className="space-y-3">
          {people.map((p) => {
            const perDay = days.map((d) => p.entries.filter((e) => e.day === d).reduce((s, e) => s + e.seconds, 0));
            const total = perDay.reduce((s, n) => s + n, 0);
            const isOpen = open.has(p.id);
            const waiting = waitingVisits(p);
            const groups = new Map<string, Group>();
            for (const e of p.entries) {
              const key = e.jobId ? `job:${e.jobId}` : `cat:${e.category}`;
              const g = groups.get(key) ?? { key, first: e, visit: null, perDay: days.map(() => []), waiting: days.map(() => []), total: 0 };
              g.first ??= e;
              const i = days.indexOf(e.day);
              if (i >= 0) g.perDay[i].push(e);
              g.total += e.seconds;
              groups.set(key, g);
            }
            for (const v of waiting) {
              const key = `job:${v.jobId}`;
              const g = groups.get(key) ?? { key, first: null, visit: v, perDay: days.map(() => []), waiting: days.map(() => []), total: 0 };
              const i = days.indexOf(v.date);
              if (i >= 0) g.waiting[i].push(v);
              groups.set(key, g);
            }
            return (
              <div key={p.id} className="overflow-hidden rounded-2xl border border-line bg-card shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
                <button
                  type="button"
                  onClick={() => toggle(p.id)}
                  aria-expanded={isOpen}
                  className="grid w-full items-center bg-[#f7f6f3] px-4 py-3.5 text-left text-sm hover:bg-[#f1efea]"
                  style={cols}
                >
                  <span className="flex items-center gap-3">
                    <ChevronDown size={16} className={cn("text-ink-soft transition-transform", !isOpen && "-rotate-90")} />
                    <Avatar id={p.id} name={p.name} size={28} />
                    <span className="font-semibold text-ink">{p.name}</span>
                    {p.running ? <span className="h-2 w-2 rounded-full bg-emerald-500" title="Clocked in" /> : null}
                  </span>
                  {perDay.map((s, i) => (
                    <span key={days[i]} className="flex items-center justify-end gap-1 tabular-nums text-ink">
                      {isAbnormalDay(s) ? <AlertTriangle size={14} className="text-amber-500" aria-label="Unusually long day" /> : null}
                      {!s && waiting.some((v) => v.date === days[i]) ? (
                        <CalendarClock size={14} className="text-sky-700" aria-label="Visit scheduled, no time logged" />
                      ) : null}
                      {formatDuration(s, format)}
                    </span>
                  ))}
                  <span className="text-right font-bold tabular-nums text-ink">{total ? formatDuration(total, format) : ""}</span>
                </button>
                {isOpen ? (
                  <div className="border-t border-line text-sm">
                    {[...groups.values()].map((g) => (
                      <div key={g.key} className="grid items-center border-b border-line px-4 py-2.5" style={cols}>
                        <span className="min-w-0 pr-2">
                          {g.first && !g.first.jobId ? (
                            <span className="font-semibold text-ink">{jobLabel(g.first)}</span>
                          ) : (
                            <Link
                              href={`/servicos/${g.first?.jobId ?? g.visit?.jobId}`}
                              className="font-semibold text-ink underline underline-offset-2 hover:text-[#1d4ed8]"
                            >
                              {g.first ? jobLabel(g.first) : `${g.visit?.jobTitle} (${jobRef(g.visit?.jobNumber)})`}
                            </Link>
                          )}
                          {(g.first?.clientName ?? g.visit?.clientName) ? (
                            <span className="block truncate text-xs text-ink-soft">{g.first?.clientName ?? g.visit?.clientName}</span>
                          ) : null}
                        </span>
                        {g.perDay.map((list, i) => {
                          const s = list.reduce((sum, e) => sum + e.seconds, 0);
                          const planned = g.waiting[i][0];
                          if (!list.length && planned) {
                            return (
                              <span key={days[i]} className="px-1">
                                <button
                                  type="button"
                                  onClick={() => onAddVisit(p.id, planned)}
                                  title={`Scheduled ${windowLabel(planned)}: add time`}
                                  className="flex h-9 w-full items-center justify-end gap-1 rounded-lg border border-dashed border-sky-300 bg-sky-50 px-2 text-xs font-semibold text-sky-800 hover:border-accent"
                                >
                                  <CalendarClock size={13} /> {planned.anytime ? "Anytime" : planned.start}
                                </button>
                              </span>
                            );
                          }
                          return (
                            <span key={days[i]} className="px-1">
                              <button
                                type="button"
                                onClick={() => (list.length === 1 ? onEdit(list[0]) : list.length > 1 ? onDay(p.id, days[i]) : onAdd(p.id))}
                                title={list.length > 1 ? "Several entries: open the day" : list.length ? "Edit entry" : "Add entry"}
                                className={cn(
                                  "h-9 w-full rounded-lg border border-line px-2 text-right tabular-nums hover:border-accent",
                                  list.some((e) => !e.endedAt) ? "text-emerald-700" : "text-ink",
                                )}
                              >
                                {s ? formatDuration(s, format) : ""}
                              </button>
                            </span>
                          );
                        })}
                        <span className="text-right tabular-nums text-ink">{formatDuration(g.total, format)}</span>
                      </div>
                    ))}
                    <div className="grid items-center border-b border-line px-4 py-2.5 font-bold" style={cols}>
                      <span className="text-ink">Tracked time</span>
                      {perDay.map((s, i) => (
                        <span key={days[i]} className="text-right tabular-nums text-ink">
                          {formatDuration(s, format)}
                        </span>
                      ))}
                      <span className="text-right tabular-nums text-ink">{formatDuration(total, format)}</span>
                    </div>
                    <div className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onAdd(p.id)}
                        className="flex h-10 items-center gap-1.5 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-accent hover:bg-cream"
                      >
                        <Plus size={16} /> Add entry
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
