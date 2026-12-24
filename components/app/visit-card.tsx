import Link from "next/link";
import { Avatar, LiveClock } from "@/components/team/team-ui";
import type { AppVisit } from "@/lib/app/queries";
import { formatDateNumericLondon } from "@/lib/format";
import { formatClock12 } from "@/lib/schedule/dates";

const STATUS: Partial<Record<AppVisit["status"], { label: string; className: string }>> = {
  completed: { label: "✓ Done", className: "bg-accent-soft text-accent" },
  active: { label: "Active", className: "bg-sky-100 text-sky-800" },
  overdue: { label: "Late", className: "bg-rose-100 text-rose-700" },
};

/** `fill` stretches it to its row, so cards side by side share one height. */
export function VisitCard({ visit, now, fill = false }: { visit: AppVisit; now: string; fill?: boolean }) {
  const status = STATUS[visit.status];
  const running = visit.people.map((p) => p.runningSince).filter(Boolean)[0] ?? null;
  const time = visit.window.anytime
    ? "Anytime"
    : [visit.window.start, visit.window.end].filter(Boolean).map(formatClock12).join(" – ");
  const clock = visit.seconds > 0 || running;
  const body = (
    <article className={`rounded-2xl border border-line bg-card p-4 ${fill ? "h-full" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 text-[15px] font-extrabold text-ink">
          {visit.clientName || visit.title}
          {/* The clock takes the room beside the name, so the service moves to its own line. */}
          <span className={`font-semibold text-ink-soft ${clock ? "block" : ""}`}>{clock ? "" : " - "}{visit.service}</span>
        </h3>
        {clock ? (
          <LiveClock
            seconds={visit.seconds}
            runningSince={running}
            serverNow={now}
            className="shrink-0 text-sm font-bold tabular-nums text-ink"
          />
        ) : null}
      </div>
      <p className="mt-1 flex flex-wrap items-center gap-2 text-sm font-semibold text-ink-soft">
        {formatDateNumericLondon(visit.date)} · {time}
        {status ? (
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${status.className}`}>{status.label}</span>
        ) : null}
        {visit.unsigned ? (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">Checklist incomplete</span>
        ) : null}
      </p>
      {visit.address ? <p className="mt-2 text-sm text-ink"><span className="font-bold">From </span>{visit.address}</p> : null}
      {visit.deliveryAddress ? <p className="text-sm text-ink"><span className="font-bold">To </span>{visit.deliveryAddress}</p> : null}
      {visit.people.length ? (
        <div className="mt-2 flex justify-end gap-1">
          {visit.people.map((p) => (
            <span key={p.id} title={p.name}>
              <Avatar id={p.id} name={p.name} />
            </span>
          ))}
        </div>
      ) : null}
    </article>
  );
  return visit.open ? (
    <Link href={`/app/visits/${visit.id}`} className={fill ? "block h-full" : "block"}>
      {body}
    </Link>
  ) : (
    body
  );
}
