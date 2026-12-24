import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ScheduleBar } from "@/components/app/schedule-bar";
import { ScheduleMap } from "@/components/app/schedule-map";
import { VisitCard } from "@/components/app/visit-card";
import { visitPins } from "@/lib/app/pins";
import { getAppDay, type AppVisit } from "@/lib/app/queries";
import { UNASSIGNED, VIEWS, scheduleHref } from "@/lib/app/schedule-view";
import { requireMember } from "@/lib/auth/member";
import { addDays, dayNum, formatClock12, isIsoDate, monthLabel, prettyDay, weekDays, weekdayShort } from "@/lib/schedule/dates";

export const dynamic = "force-dynamic";

const arrow = "grid h-11 w-9 shrink-0 place-items-center rounded-xl text-ink";

export default async function AppSchedule({
  searchParams,
}: {
  searchParams: Promise<{ day?: string; view?: string; team?: string }>;
}) {
  const member = await requireMember();
  const params = await searchParams;
  const data = await getAppDay(member, params.day && isIsoDate(params.day) ? params.day : undefined);
  const view = VIEWS.find((v) => v.key === params.view)?.key ?? "list";
  // Whose visits: managers only. A collaborator's list already holds nobody else's.
  const people = member.role === "admin" ? [...data.team, { id: UNASSIGNED, name: "Unassigned" }] : [];
  const picked = (params.team ?? "").split(",").filter((id) => people.some((p) => p.id === id));
  const selected = picked.length ? picked : null;
  const shows = (v: AppVisit, id: string) => (id === UNASSIGNED ? v.people.length === 0 : v.people.some((p) => p.id === id));
  const visits = selected ? data.visits.filter((v) => selected.some((id) => shows(v, id))) : data.visits;
  const go = (day: string) => scheduleHref(day, view, selected);

  const columns = people.length
    ? people
        .filter((p) => (selected ? selected.includes(p.id) : p.id !== UNASSIGNED || visits.some((v) => v.people.length === 0)))
        .map((p) => ({ ...p, visits: visits.filter((v) => shows(v, p.id)) }))
    : [{ id: member.memberId ?? "me", name: member.name, visits }];

  return (
    <>
      <ScheduleBar key={`${view}-${selected?.join() ?? ""}`} day={data.day} month={monthLabel(data.day)} view={view} people={people} selected={selected} />
      <div className="mt-2 flex items-center">
        <Link href={go(addDays(data.day, -7))} aria-label="Previous week" className={arrow}>
          <ChevronLeft size={18} />
        </Link>
        <ul className="grid flex-1 grid-cols-7 gap-1">
          {weekDays(data.day).map((d) => (
            <li key={d}>
              <Link
                href={go(d)}
                aria-label={prettyDay(d)}
                aria-current={d === data.day ? "date" : undefined}
                className={`flex flex-col items-center rounded-xl py-1.5 text-[11px] font-bold ${
                  d === data.day ? "bg-ink text-white" : d === data.today ? "bg-accent-soft text-accent" : "text-ink-soft"
                }`}
              >
                {weekdayShort(d)}
                <span className="text-base">{dayNum(d)}</span>
              </Link>
            </li>
          ))}
        </ul>
        <Link href={go(addDays(data.day, 7))} aria-label="Next week" className={arrow}>
          <ChevronRight size={18} />
        </Link>
      </div>
      <h1 className="mt-3 flex items-center justify-between text-sm font-extrabold text-ink">
        {prettyDay(data.day)}
        {data.day === data.today ? null : <Link href={go(data.today)} className="py-1 text-accent">Today</Link>}
      </h1>

      <div className="mt-3">
        {view === "day" ? (
          <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2">
            {columns.map((c) => (
              <section key={c.id} className="min-w-[15rem] flex-1">
                <h2 className="flex justify-between gap-2 border-b-2 border-line pb-1 text-sm font-extrabold text-ink">
                  <span className="truncate">{c.name}</span>
                  <span className="text-ink-soft">{c.visits.filter((v) => v.status === "completed").length}/{c.visits.length}</span>
                </h2>
                <div className="mt-2 space-y-2">
                  {c.visits.length === 0 ? <p className="py-3 text-sm text-ink-soft">No scheduled appointments</p> : null}
                  {c.visits.map((v) => <DayBlock key={v.id} visit={v} />)}
                </div>
              </section>
            ))}
          </div>
        ) : visits.length === 0 ? (
          <p className="rounded-2xl border border-line bg-card p-4 text-sm text-ink-soft">No scheduled appointments</p>
        ) : view === "map" ? (
          <ScheduleMap key={data.day} pins={visitPins(visits)} cards={visits.map((v) => ({ id: v.id, card: <VisitCard visit={v} now={data.now} /> }))} />
        ) : (
          <div className="space-y-3">
            {visits.map((v) => <VisitCard key={v.id} visit={v} now={data.now} />)}
          </div>
        )}
      </div>
    </>
  );
}

function DayBlock({ visit }: { visit: AppVisit }) {
  const done = visit.status === "completed";
  const time = visit.window.anytime
    ? "Anytime"
    : [visit.window.start, visit.window.end].filter(Boolean).map(formatClock12).join(" – ");
  const body = (
    <div className={`rounded-xl border border-line border-l-4 bg-card p-3 text-sm ${done ? "border-l-slate-400 text-ink-mute line-through" : "border-l-accent text-ink"}`}>
      <p className="font-bold">{visit.clientName || visit.title} - {visit.service}</p>
      <p>{time}</p>
      <p className="truncate">{visit.address}</p>
    </div>
  );
  return visit.open ? <Link href={`/app/visits/${visit.id}`} className="block">{body}</Link> : body;
}
