import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, Phone, ReceiptText } from "lucide-react";
import { ActionButton } from "@/components/app/action-button";
import { LinesBox } from "@/components/app/lines-box";
import { LinkedRecords } from "@/components/app/linked-records";
import { PhotoGrid } from "@/components/app/photo-grid";
import { EditLines, EditVisit, NotesBox } from "@/components/app/record-sheets";
import { SendDocument } from "@/components/app/send-document";
import { StopsBox } from "@/components/app/stops-box";
import { outlineButton, primaryButton } from "@/components/app/styles";
import { Box, PageTitle } from "@/components/app/ui";
import { canOpenJob } from "@/lib/app/access";
import { getJobFieldWork } from "@/lib/app/field-work";
import { amountInput, catalogChoices, lineInputs, sendDraftFor, teamChoices } from "@/lib/app/forms";
import { invoiceJobFromApp, setJobOpenFromApp } from "@/lib/app/funnel-actions";
import { locateStops, requestStops } from "@/lib/app/queries";
import { requireManager } from "@/lib/auth/member";
import { getValidAccessToken } from "@/lib/email/google";
import { formatDateNumericLondon, formatDateTimeLondon, formatGBP } from "@/lib/format";
import { getJobDetail } from "@/lib/jobs/queries";
import { JOB_STATUS_META } from "@/lib/jobs/status";
import { PACKING_VISIT_TITLE, REMOVAL_VISIT_TITLE, estimatedMinutes, isPackingVisit } from "@/lib/jobs/visit-kinds";
import { getRequestDetail } from "@/lib/requests/queries";
import { formatClock12 } from "@/lib/schedule/dates";
import { getVisitMembers } from "@/lib/team/queries";

export const dynamic = "force-dynamic";

/** The whole job for a manager: every visit, items, invoice. The crew works on the visit page. */
export default async function AppJob({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireManager();
  const { id } = await params;
  if (!(await canOpenJob(member, id))) notFound();
  const j = await getJobDetail(id);
  if (!j) notFound();
  const visits = j.visits.filter((v) => v.status !== "cancelled");
  const [request, members, team, catalog, field, draft, gmail] = await Promise.all([
    j.linked_request_id ? getRequestDetail(j.linked_request_id) : null,
    getVisitMembers(visits.map((v) => v.id)),
    teamChoices(member),
    catalogChoices(member),
    getJobFieldWork(id),
    sendDraftFor("job", id),
    getValidAccessToken(member.companyId).catch(() => null),
  ]);
  const closed = j.status === "done" || j.status === "cancelled";
  const invoice = j.invoices.find((i) => i.status !== "cancelled");
  const minutes = estimatedMinutes(request?.estimated_hours ?? []);
  const stop = (address: string) => (address ? [{ address, floor: "", lift: null, parking: "", bedrooms: null, place: null }] : []);
  const stops = await locateStops(
    request
      ? requestStops(request)
      : { collections: stop(j.pickup_address || j.property_address), deliveries: stop(j.delivery_address) },
  );
  const signed = new Map(field.signatures.map((s) => [s.visitId, s]));
  // A move with packing has two kinds of visit: offer the ones still to be scheduled.
  const missing = j.needs_packing ? [PACKING_VISIT_TITLE, REMOVAL_VISIT_TITLE].filter((t) => !visits.some((v) => v.title === t)) : [];
  const when = (v: (typeof visits)[number]) =>
    v.later || !v.visit_date
      ? "Not scheduled"
      : `${formatDateNumericLondon(v.visit_date)} · ${v.anytime || !v.start_time ? "Anytime" : [v.start_time, v.end_time].filter(Boolean).map((t) => formatClock12(t.slice(0, 5))).join(" – ")}`;
  return (
    <>
      <PageTitle title={`Job ${j.number}`} subtitle={j.client_name} back="/app/search?kind=jobs" />
      <div className="space-y-3">
        <div className="rounded-2xl border border-line bg-card p-4">
          <p className="flex items-baseline justify-between gap-3 text-sm font-bold text-ink">
            <span>{JOB_STATUS_META[j.list_status].label}</span>
            <span className="text-2xl font-extrabold">{formatGBP(j.total)}</span>
          </p>
          <p className="text-sm text-ink-soft">{j.title || "Removal service"}</p>
        </div>
        {invoice ? (
          <Link href={`/app/invoices/${invoice.id}`} className={primaryButton}><ReceiptText size={18} aria-hidden /> Open invoice {invoice.number}</Link>
        ) : j.status === "cancelled" ? null : (
          <ActionButton primary run={invoiceJobFromApp.bind(null, id)} goTo="/app/invoices"><ReceiptText size={18} aria-hidden /> Create invoice</ActionButton>
        )}
        <div className="grid grid-cols-2 gap-2">
          <SendDocument kind="job" id={id} draft={draft} sent={Boolean(j.approval_sent_at)} connected={Boolean(gmail)} />
          {j.client_phone ? <a href={`tel:${j.client_phone.replace(/[^+\d]/g, "")}`} className={outlineButton}><Phone size={16} aria-hidden /> Call</a> : null}
        </div>

        <Box title="Schedule">
          {visits.length === 0 ? <p className="text-sm text-ink-soft">No visit yet. The crew sees the job once it has a visit with their name.</p> : null}
          <ul className="divide-y divide-line">
            {visits.map((v) => {
              const people = members.get(v.id) ?? [];
              const signature = signed.get(v.id);
              return (
                <li key={v.id} className="flex items-center gap-1 py-1">
                  <Link href={`/app/visits/${v.id}`} className="flex min-h-14 min-w-0 flex-1 items-center gap-2 py-2 text-sm text-ink">
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold">{when(v)}{v.status === "done" ? " · ✓ Done" : ""}</span>
                      <span className="block text-ink-soft">
                        {[isPackingVisit(v.title) || v.title === REMOVAL_VISIT_TITLE ? v.title : "", people.map((m) => m.name).join(", ") || "Nobody assigned"].filter(Boolean).join(" · ")}
                      </span>
                      {v.instructions ? <span className="line-clamp-2 block text-ink-soft">{v.instructions}</span> : null}
                      {signature ? <span className="block text-ink-soft">{signature.signed ? "Signed by the customer" : `No signature: ${signature.skipReason}`}</span> : null}
                    </span>
                    <ChevronRight size={16} className="shrink-0 text-ink-mute" aria-hidden />
                  </Link>
                  <EditVisit
                    jobId={id}
                    team={team}
                    minutes={minutes}
                    visit={{
                      id: v.id, date: v.visit_date ?? "", start: v.anytime ? "" : v.start_time, end: v.anytime ? "" : v.end_time,
                      memberIds: people.map((m) => m.id), instructions: v.instructions,
                    }}
                  />
                </li>
              );
            })}
          </ul>
          {closed ? null : (
            <div className="mt-3 space-y-2">
              {missing.map((title) => (
                <EditVisit key={title} jobId={id} team={team} minutes={title === REMOVAL_VISIT_TITLE ? minutes : undefined} title={title} label={`Schedule ${title.split(" ")[0].toLowerCase()}`} />
              ))}
              {missing.length ? null : <EditVisit jobId={id} team={team} minutes={minutes} label={visits.length ? "Schedule another visit" : "Schedule visit"} />}
            </div>
          )}
        </Box>

        <StopsBox title="Collection address" stops={stops.collections} />
        <StopsBox title="Delivery address" stops={stops.deliveries} />
        <LinesBox
          lines={j.lines}
          discount={j.discount}
          tax={j.tax}
          total={j.total}
          action={<EditLines kind="job" id={id} lines={lineInputs(j.lines)} amounts={{ discount: amountInput(j.discount), tax: amountInput(j.tax) }} catalog={catalog} />}
        >
          {invoice ? <p className="mt-2 text-xs text-ink-soft">Changing the items here does not change invoice {invoice.number}.</p> : null}
        </LinesBox>
        {request ? (
          <Box title="Inventory list">
            <p className="whitespace-pre-wrap text-sm text-ink">{request.inventory_description.trim() || "—"}</p>
            {request.files.length ? (
              <div className="mt-3"><PhotoGrid small files={request.files.map((f) => ({ href: `/app/files/request/${f.id}`, name: f.file_name, image: true }))} /></div>
            ) : null}
          </Box>
        ) : null}
        {field.notes.length ? (
          <Box title="Crew notes">
            <ul className="space-y-4">
              {field.notes.map((n) => (
                <li key={n.id}>
                  <p className="text-xs text-ink-soft">{n.author} · {formatDateTimeLondon(n.at)}</p>
                  <p className="whitespace-pre-wrap text-sm text-ink">{n.content}</p>
                  {n.photos.length ? <div className="mt-2"><PhotoGrid small files={n.photos.map((p) => ({ ...p, image: true }))} /></div> : null}
                </li>
              ))}
            </ul>
          </Box>
        ) : null}
        <NotesBox kind="job" id={id} notes={j.notes} />
        <LinkedRecords clientId={j.client_id} requestId={j.linked_request_id} quoteId={j.quote_id} jobId={id} current={id} />
        <ActionButton
          run={setJobOpenFromApp.bind(null, id, closed)}
          confirm={closed ? `Re-open job ${j.number}?` : `Close job ${j.number}? Visits still open are marked as done.`}
        >
          {closed ? "Re-open job" : "Close job"}
        </ActionButton>
      </div>
    </>
  );
}
