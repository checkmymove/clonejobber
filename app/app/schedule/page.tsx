import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { VisitCard } from "@/components/app/visit-card";
import { getAppDay } from "@/lib/app/queries";
import { requireMember } from "@/lib/auth/member";
import { addDays, dayNum, isIsoDate, prettyDay, weekDays, weekdayShort } from "@/lib/schedule/dates";

export const dynamic = "force-dynamic";

const arrow = "grid h-10 w-10 place-items-center rounded-xl border border-line bg-card text-ink";

export default async function AppSchedule({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const member = await requireMember();
  const { day } = await searchParams;
  const data = await getAppDay(member, day && isIsoDate(day) ? day : undefined);
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <Link href={`/app/schedule?day=${addDays(data.day, -7)}`} aria-label="Previous week" className={arrow}>
          <ChevronLeft size={18} />
        </Link>
        <h1 className="text-lg font-extrabold text-ink">{prettyDay(data.day)}</h1>
        <Link href={`/app/schedule?day=${addDays(data.day, 7)}`} aria-label="Next week" className={arrow}>
          <ChevronRight size={18} />
        </Link>
      </div>
      <ul className="mt-3 grid grid-cols-7 gap-1">
        {weekDays(data.day).map((d) => (
          <li key={d}>
            <Link
              href={`/app/schedule?day=${d}`}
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
      <div className="mt-4 space-y-3">
        {data.visits.map((v) => (
          <VisitCard key={v.id} visit={v} now={data.now} />
        ))}
        {data.visits.length === 0 ? (
          <p className="rounded-2xl border border-line bg-card p-4 text-sm text-ink-soft">Nothing scheduled.</p>
        ) : null}
      </div>
    </>
  );
}
