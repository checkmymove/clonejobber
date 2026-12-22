import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { TimeLog } from "@/components/app/time-log";
import { TrackTime } from "@/components/app/track-time";
import { listOpenJobs } from "@/lib/app/office";
import { getAppDay, getRunningClock, getTimeLog } from "@/lib/app/queries";
import { requireMember } from "@/lib/auth/member";
import { todayLondonInput } from "@/lib/format";
import { addDays, isIsoDate, prettyDay } from "@/lib/schedule/dates";
import { formatHoursMinutes } from "@/lib/team/time";

export const dynamic = "force-dynamic";

const tabClass = (current: boolean) =>
  `flex min-h-11 items-center justify-center rounded-lg text-sm font-bold ${current ? "bg-card text-ink shadow-sm" : "text-ink-soft"}`;

export default async function AppTimesheet({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; day?: string; add?: string }>;
}) {
  const member = await requireMember();
  const params = await searchParams;
  const manager = member.role === "admin";
  const today = todayLondonInput();
  const adding = manager && params.add === "1";
  const log = adding || params.tab === "log";
  const day = log && params.day && isIsoDate(params.day) ? params.day : today;
  const data = await getTimeLog(member, day);

  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight text-ink">Timesheet</h1>
      <nav aria-label="Timesheet" className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-200/70 p-1">
        <Link href="/app/timesheet" aria-current={log ? undefined : "page"} className={tabClass(!log)}>Track Time</Link>
        <Link href="/app/timesheet?tab=log" aria-current={log ? "page" : undefined} className={tabClass(log)}>Time Log</Link>
      </nav>
      <div className="mt-4">
        {log ? (
          <>
            <div className="mb-3 flex items-center justify-between">
              <Link href={`/app/timesheet?tab=log&day=${addDays(day, -1)}`} aria-label="Previous day" className="grid h-11 w-11 place-items-center rounded-xl border border-line bg-card text-ink">
                <ChevronLeft size={18} />
              </Link>
              <p className="text-center text-[15px] font-extrabold text-ink">
                {prettyDay(day)}
                {day === today ? null : <Link href="/app/timesheet?tab=log" className="block text-sm text-accent">Today</Link>}
              </p>
              <Link href={`/app/timesheet?tab=log&day=${addDays(day, 1)}`} aria-label="Next day" className="grid h-11 w-11 place-items-center rounded-xl border border-line bg-card text-ink">
                <ChevronRight size={18} />
              </Link>
            </div>
            <TimeLog key={`${day}-${adding}`} day={day} entries={data.entries} people={data.people} me={member.memberId} jobs={manager ? await listOpenJobs(member) : []} canEdit={manager} adding={adding} />
          </>
        ) : (
          <Track member={member} now={data.now} total={data.entries.filter((e) => e.memberId === member.memberId).reduce((s, e) => s + e.seconds, 0)} />
        )}
        <p className="mt-3 text-xs text-ink-soft">Stopped timers count to the nearest half hour here, as on the timesheet that is paid.</p>
      </div>
    </>
  );
}

async function Track({ member, now, total }: { member: Awaited<ReturnType<typeof requireMember>>; now: string; total: number }) {
  if (!member.memberId) {
    return (
      <p className="rounded-2xl border border-line bg-card p-4 text-sm text-ink">
        To use the timer, add your login email to your own record in Team.
      </p>
    );
  }
  const [running, today] = await Promise.all([getRunningClock(member), getAppDay(member)]);
  return (
    <div className="space-y-3">
      <TrackTime
        running={running}
        now={now}
        visits={today.visits.filter((v) => v.open && v.status !== "completed").map((v) => ({ id: v.id, label: `${v.clientName || v.title} · ${v.service}` }))}
      />
      <p className="flex justify-between rounded-2xl border border-line bg-card p-4 text-sm font-bold text-ink">
        Total Today <span className="text-lg font-extrabold">{formatHoursMinutes(total)}</span>
      </p>
    </div>
  );
}
