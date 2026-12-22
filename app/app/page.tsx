import { VisitCard } from "@/components/app/visit-card";
import { getAppDay } from "@/lib/app/queries";
import { requireMember } from "@/lib/auth/member";
import { formatGBP } from "@/lib/format";
import { prettyDay } from "@/lib/schedule/dates";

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
  const count = data.visits.length;
  return (
    <>
      <p className="text-sm font-semibold text-ink-mute">{prettyDay(data.day)}</p>
      <h1 className="text-2xl font-extrabold tracking-tight text-ink">
        {greeting(new Date(data.now))}
        {member.memberId ? `, ${member.name.split(" ")[0]}` : ""}
      </h1>
      <p className="mt-4 text-sm font-bold text-ink-soft">
        {count} {count === 1 ? "visit" : "visits"}
        {data.worth === null ? "" : ` worth ${formatGBP(data.worth)}`} · {data.completed} complete
      </p>
      <div className="mt-3 space-y-3">
        {data.visits.map((v) => (
          <VisitCard key={v.id} visit={v} now={data.now} />
        ))}
        {count === 0 ? (
          <p className="rounded-2xl border border-line bg-card p-4 text-sm text-ink-soft">Nothing scheduled for today.</p>
        ) : null}
      </div>
    </>
  );
}
