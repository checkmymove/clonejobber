import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Phone, ReceiptText } from "lucide-react";
import { PhotoGrid } from "@/components/app/photo-grid";
import { StopsBox } from "@/components/app/stops-box";
import { Box } from "@/components/app/ui";
import { VisitTabs } from "@/components/app/visit-tabs";
import { ChecklistBox, VisitWork } from "@/components/app/visit-work";
import { getAppVisit } from "@/lib/app/queries";
import { requireMember } from "@/lib/auth/member";
import { COMPANY_PHONE_DISPLAY } from "@/lib/email/templates";
import { formatDateNumericLondon, formatGBP, todayLondonInput } from "@/lib/format";
import { formatClock12 } from "@/lib/schedule/dates";
import { listTeam } from "@/lib/team/queries";

export const dynamic = "force-dynamic";

function when(v: { date: string | null; start: string; end: string; anytime: boolean }): string {
  if (!v.date) return "Unscheduled";
  const time = v.anytime || !v.start ? "Anytime" : [v.start, v.end].filter(Boolean).map((t) => formatClock12(t.slice(0, 5))).join(" – ");
  return `${formatDateNumericLondon(v.date)} · ${time}`;
}

export default async function AppVisitPage({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireMember();
  const { id } = await params;
  const job = await getAppVisit(member, id);
  if (!job) notFound();
  // Only a manager can schedule the next visit, so only a manager gets the team.
  const people = member.role === "admin" ? (await listTeam(member.companySlug)).map((m) => ({ id: m.id, name: m.name })) : [];
  const phone = job.clientPhone.replace(/[^+\d]/g, "");
  const current = job.visits.find((v) => v.id === id);
  // Each day has its own crew: packing and removal are never mixed.
  const team = current?.team ?? [];
  const onMyWay = { clientName: job.clientName, phone: job.clientPhone, companyName: member.companyName, companyPhone: COMPANY_PHONE_DISPLAY };

  return (
    <>
      <div className="flex items-start gap-3">
        <Link href="/app" aria-label="Back" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-card text-ink">
          <ArrowLeft size={18} />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-extrabold tracking-tight text-ink">Job · {job.clientName}</h1>
          {current ? <p className="mt-1 text-sm font-bold text-ink">{current.title} · <span className="inline-block">{when(current)}</span></p> : null}
        </div>
        {phone ? (
          <a href={`tel:${phone}`} aria-label={`Call ${job.clientName}`} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-white">
            <Phone size={18} />
          </a>
        ) : null}
      </div>

      <div className="mt-4">
        <VisitWork
          visitId={job.id}
          done={job.done}
          last={job.last && !job.office?.closed}
          timer={job.timer}
          crew={job.crew}
          me={member.memberId}
          ready={job.ready}
          checklist={job.checklist}
          manager={job.office ? { hasInvoice: Boolean(job.office.invoiceId) } : null}
          team={people}
          today={todayLondonInput()}
        >
          <VisitTabs
            visitId={job.id}
            notesReady={job.ready}
            notes={job.notes}
            visit={
              <div className="space-y-3">
                {job.office?.invoiceId ? (
                  <Link href={`/app/invoices/${job.office.invoiceId}`} className="flex items-center gap-2 rounded-2xl border border-line bg-card p-4 text-sm font-bold text-ink">
                    <ReceiptText size={18} aria-hidden /> Open invoice
                  </Link>
                ) : null}
                <StopsBox title="Collection address" stops={job.collections} note={job.instructions} onMyWay={onMyWay} />
                <StopsBox title="Delivery address" stops={job.deliveries} onMyWay={onMyWay} />

                <Box title="Products & services">
                  {job.lines.length === 0 ? <p className="text-sm text-ink-soft">No items.</p> : null}
                  <ul className="divide-y divide-line">
                    {job.lines.map((l, i) => (
                      <li key={i} className="flex justify-between gap-3 py-3 text-sm text-ink first:pt-0 last:pb-0">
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
                        <span className="font-bold">{v.title} · {when(v)}</span>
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
                  {job.inventoryPhotos.length ? (
                    <div className="mt-3">
                      <PhotoGrid small files={job.inventoryPhotos.map((f) => ({ ...f, image: true }))} />
                    </div>
                  ) : null}
                </Box>
                {job.ready ? <ChecklistBox checklist={job.checklist} /> : null}
              </div>
            }
            details={
              <div className="space-y-3">
                <Box title="Client">
                  <p className="text-[15px] font-bold text-ink">{job.clientName}</p>
                  {phone ? <a href={`tel:${phone}`} className="text-sm font-semibold text-accent underline">{job.clientPhone}</a> : null}
                  {job.office ? (
                    <Link href={`/app/clients/${job.office.clientId}`} className="mt-2 block text-sm font-bold text-accent underline">
                      Open client
                    </Link>
                  ) : null}
                </Box>
                <Box title="Property">
                  <p className="text-sm text-ink">{job.collections[0]?.address || "No address yet."}</p>
                </Box>
                <Box title="Job">
                  <p className="text-sm font-bold text-ink">{job.number}</p>
                  {current ? <p className="text-sm text-ink-soft">{current.title}</p> : null}
                </Box>
              </div>
            }
            files={
              job.photos.length ? <PhotoGrid files={job.photos} /> : <p className="rounded-2xl border border-line bg-card p-4 text-sm text-ink-soft">No files yet.</p>
            }
          />
        </VisitWork>
      </div>
    </>
  );
}
