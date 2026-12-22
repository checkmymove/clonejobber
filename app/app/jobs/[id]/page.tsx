import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronDown, Phone } from "lucide-react";
import { DirectionsLink } from "@/components/app/directions-link";
import { getAppJob, type AppStop } from "@/lib/app/queries";
import { requireMember } from "@/lib/auth/member";
import { formatDateNumericLondon, formatGBP } from "@/lib/format";
import { formatClock12 } from "@/lib/schedule/dates";

export const dynamic = "force-dynamic";

function Box({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-card p-4">
      <h2 className="text-[13px] font-extrabold uppercase tracking-wide text-ink-soft">{title}</h2>
      <div className="mt-2">{children}</div>
    </section>
  );
}

function Stops({ title, stops }: { title: string; stops: AppStop[] }) {
  return (
    <Box title={title}>
      {stops.length === 0 ? <p className="text-sm text-ink-soft">No address yet.</p> : null}
      <div className="space-y-4">
        {stops.map((s, i) => (
          <div key={i}>
            <p className="text-[15px] font-semibold text-ink">
              {stops.length > 1 ? `${i + 1}. ` : ""}
              {s.address}
            </p>
            {s.floor || s.parking || s.bedrooms !== null || s.lift !== null ? (
              <details className="group mt-2">
                <summary className="flex cursor-pointer list-none items-center gap-1 text-sm font-bold text-ink-soft">
                  <ChevronDown size={16} className="transition-transform group-open:rotate-180" aria-hidden /> Details
                </summary>
                <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 text-sm text-ink">
                  <dt className="font-bold">Floor</dt>
                  <dd>{s.floor || "—"}</dd>
                  <dt className="font-bold">Lift</dt>
                  <dd>{s.lift === null ? "—" : s.lift ? "Yes" : "No"}</dd>
                  <dt className="font-bold">Parking</dt>
                  <dd>{s.parking || "—"}</dd>
                  <dt className="font-bold">Bedrooms</dt>
                  <dd>{s.bedrooms ?? "—"}</dd>
                </dl>
              </details>
            ) : null}
            <DirectionsLink address={s.address} />
          </div>
        ))}
      </div>
    </Box>
  );
}

export default async function AppJob({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireMember();
  const { id } = await params;
  const job = await getAppJob(member, id);
  if (!job) notFound();
  const team = [...new Set(job.visits.flatMap((v) => v.team))];

  return (
    <>
      <div className="flex items-start gap-3">
        <Link href="/app" aria-label="Back" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-card text-ink">
          <ArrowLeft size={18} />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-extrabold tracking-tight text-ink">Job · {job.clientName}</h1>
          <p className="text-sm font-semibold text-ink-soft">{job.title || `Job #${job.number}`}</p>
        </div>
        {job.clientPhone ? (
          <a href={`tel:${job.clientPhone.replace(/[^+\d]/g, "")}`} aria-label={`Call ${job.clientName}`} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-white">
            <Phone size={18} />
          </a>
        ) : null}
      </div>

      <div className="mt-4 space-y-3">
        <Stops title="Collection address" stops={job.collections} />
        <Stops title="Delivery address" stops={job.deliveries} />

        <Box title="Products & services">
          {job.lines.length === 0 ? <p className="text-sm text-ink-soft">No items.</p> : null}
          <ul className="space-y-2">
            {job.lines.map((l, i) => (
              <li key={i} className="flex justify-between gap-3 text-sm text-ink">
                <span className="min-w-0">
                  <span className="font-bold">{l.name}</span> × {l.quantity}
                  {l.description ? <span className="block whitespace-pre-wrap text-ink-soft">{l.description}</span> : null}
                </span>
                {l.total === null ? null : <span className="shrink-0 font-semibold">{formatGBP(l.total)}</span>}
              </li>
            ))}
          </ul>
          {job.total === null ? null : (
            <p className="mt-3 flex justify-between border-t border-line pt-2 text-sm font-extrabold text-ink">
              <span>Total</span>
              <span>{formatGBP(job.total)}</span>
            </p>
          )}
        </Box>

        <Box title="Schedule">
          <ul className="space-y-2">
            {job.visits.map((v) => (
              <li key={v.id} className="text-sm text-ink">
                <span className="font-bold">{v.date ? formatDateNumericLondon(v.date) : "Unscheduled"}</span>
                {v.date ? ` · ${v.anytime || !v.start ? "Anytime" : [v.start, v.end].filter(Boolean).map((t) => formatClock12(t.slice(0, 5))).join(" – ")}` : ""}
                {v.done ? " · ✓ Done" : ""}
                {v.instructions ? <span className="block whitespace-pre-wrap text-ink-soft">{v.instructions}</span> : null}
              </li>
            ))}
          </ul>
        </Box>

        <Box title="Team">
          <p className="text-sm text-ink">{team.length ? team.join(", ") : "Nobody assigned yet."}</p>
        </Box>

        <Box title="Inventory list">
          <p className="whitespace-pre-wrap text-sm text-ink">{job.inventory || "—"}</p>
        </Box>
      </div>
    </>
  );
}
