import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { ShareButton } from "@/components/app/location-share";
import { DayCarousel } from "@/components/app/day-carousel";
import { Box } from "@/components/app/ui";
import { VisitCard } from "@/components/app/visit-card";
import { getOfficeSummary } from "@/lib/app/office";
import { getAppDay, getWeekTime } from "@/lib/app/queries";
import { requireMember } from "@/lib/auth/member";
import { sql } from "@/lib/db";
import { locationReady } from "@/lib/location/ready";
import { getShare } from "@/lib/location/share";
import { formatGBP } from "@/lib/format";
import { prettyDay, weekDays } from "@/lib/schedule/dates";
import { formatHoursMinutes } from "@/lib/team/time";

export const dynamic = "force-dynamic";

function greeting(now: Date): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", hourCycle: "h23" }).format(now),
  );
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

export default async function AppHome() {
  const member = await requireMember();
  const data = await getAppDay(member);
  const [weekSeconds, office] = await Promise.all([
    getWeekTime(member, weekDays(data.today)),
    member.role === "admin" ? getOfficeSummary(member) : null,
  ]);
  // The crew turn it on when they set off; once on, the bar at the top takes over.
  const offerShare = member.role !== "admin" && member.memberId !== null && (await locationReady());
  const share = offerShare ? await getShare(sql, member.memberId!) : null;
  const count = data.visits.length;
  const next = data.visits.find((v) => v.status !== "completed") ?? data.visits[0];
  return (
    <>
      <p className="text-sm font-semibold text-ink-mute">{prettyDay(data.day)}</p>
      <h1 className="text-2xl font-extrabold tracking-tight text-ink">
        {greeting(new Date(data.now))}
        {member.memberId ? `, ${member.name.split(" ")[0]}` : ""}
      </h1>
      {offerShare && !share?.until ? (
        <div className="mt-4">
          <ShareButton on={false} tracker={Boolean(share?.trackerSeenAt)} />
        </div>
      ) : null}
      <div className="mt-4 flex items-end justify-between gap-3">
        <p className="text-sm font-bold text-ink-soft">
          {count} {count === 1 ? "visit" : "visits"}
          {data.worth === null ? "" : ` worth ${formatGBP(data.worth)}`} · {data.completed} complete
        </p>
        <Link href={`/app/schedule?view=list&day=${data.day}`} className="shrink-0 py-1 text-sm font-bold text-accent">
          View all
        </Link>
      </div>
      {count === 0 ? (
        <p className="mt-3 rounded-2xl border border-line bg-card p-4 text-sm text-ink-soft">Nothing scheduled for today.</p>
      ) : (
        <DayCarousel first={Math.max(0, data.visits.findIndex((v) => v.id === next?.id))}>
          {[
            ...data.visits.map((v) => <VisitCard key={v.id} visit={v} now={data.now} fill />),
            ...(office ? [<NewJobCard key="new" />] : []),
          ]}
        </DayCarousel>
      )}
      {count === 0 && office ? <div className="mt-3"><NewJobCard /></div> : null}

      <div className="mt-5 space-y-3">
        <Box title="This week">
          <p className="flex items-baseline justify-between text-sm text-ink">
            {member.role === "admin" ? "Team time completed" : "Time completed"}
            <span className="text-xl font-extrabold">{formatHoursMinutes(weekSeconds)}</span>
          </p>
          <Link href="/app/timesheet?tab=log" className="mt-1 inline-block py-1 text-sm font-bold text-accent">View timesheet</Link>
        </Box>
        {office ? <Office summary={office} /> : null}
      </div>
    </>
  );
}

function NewJobCard() {
  return (
    <Link href="/app/new/job" className="flex h-full min-h-24 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line p-4 text-sm font-bold text-accent">
      <Plus size={18} aria-hidden /> Schedule a New Job
    </Link>
  );
}

function Change({ value }: { value: number | null }) {
  if (value === null) return null;
  return (
    <span className={`text-xs font-bold ${value >= 0 ? "text-accent" : "text-rose-700"}`}>
      {value >= 0 ? "▲" : "▼"} {Math.abs(value)}% on last week
    </span>
  );
}

function Office({ summary }: { summary: Awaited<ReturnType<typeof getOfficeSummary>> }) {
  const open = summary.todo.filter((t) => t.n > 0);
  const list: Record<string, string> = {
    quotes: "quotes&status=changes", jobs: "jobs&status=action_required",
    awaiting: "invoices&status=awaiting_payment", past_due: "invoices&status=past_due",
  };
  return (
    <>
      <Box title="To do">
        {open.length === 0 ? <p className="text-sm text-ink-soft">Nothing waiting for you.</p> : null}
        <ul className="divide-y divide-line">
          {open.map((t) => (
            <li key={t.key}>
              <Link href={`/app/search?kind=${list[t.key]}`} className="flex min-h-12 items-center gap-3 py-2 text-sm text-ink">
                <span className="grid h-7 min-w-7 place-items-center rounded-full bg-accent-soft px-2 text-xs font-extrabold text-accent">{t.n}</span>
                <span className="min-w-0 flex-1 font-semibold">{t.label}</span>
                <span className="font-bold">{formatGBP(t.total)}</span>
                <ChevronRight size={16} className="text-ink-mute" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </Box>
      <Box title="Business health">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-sm text-ink-soft">Job value this week</p>
            <p className="text-xl font-extrabold text-ink">{formatGBP(summary.jobValue.value)}</p>
            <Change value={summary.jobValue.change} />
          </div>
          <div>
            <p className="text-sm text-ink-soft">Visits scheduled</p>
            <p className="text-xl font-extrabold text-ink">{summary.visits.value}</p>
            <Change value={summary.visits.change} />
          </div>
        </div>
      </Box>
    </>
  );
}
