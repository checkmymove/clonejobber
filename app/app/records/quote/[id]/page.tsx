import Link from "next/link";
import { notFound } from "next/navigation";
import { Banknote, Briefcase, Eye, FileText, Pencil, ThumbsUp } from "lucide-react";
import { ActionButton } from "@/components/app/action-button";
import { LinesBox } from "@/components/app/lines-box";
import { LinkedRecords } from "@/components/app/linked-records";
import { NotesBox } from "@/components/app/record-sheets";
import { SendDocument } from "@/components/app/send-document";
import { StopsBox } from "@/components/app/stops-box";
import { outlineButton, primaryButton } from "@/components/app/styles";
import { Box, PageTitle } from "@/components/app/ui";
import { sendDraftFor } from "@/lib/app/forms";
import { archiveQuoteFromApp, setQuoteStatusFromApp } from "@/lib/app/funnel-actions";
import { ownsRecord } from "@/lib/app/office";
import { locateStops, requestStops } from "@/lib/app/queries";
import { requireManager } from "@/lib/auth/member";
import { getValidAccessToken } from "@/lib/email/google";
import { formatDateNumericLondon, formatGBP } from "@/lib/format";
import { getQuoteDeposits } from "@/lib/payments/queries";
import { quoteListStatus } from "@/lib/quotes/metrics";
import { getQuoteDetail } from "@/lib/quotes/queries";
import { getRequestDetail } from "@/lib/requests/queries";

export const dynamic = "force-dynamic";

export default async function AppQuote({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireManager();
  const { id } = await params;
  if (!(await ownsRecord(member, "quote", id))) notFound();
  const q = await getQuoteDetail(id);
  if (!q) notFound();
  const [request, deposits, draft, gmail] = await Promise.all([
    q.request_id ? getRequestDetail(q.request_id) : null,
    getQuoteDeposits(id),
    sendDraftFor("quote", id),
    getValidAccessToken(member.companyId).catch(() => null),
  ]);
  const archived = Boolean(q.archived_at);
  const open = !archived && !q.job_id;
  const waiting = ["draft", "sent", "changes_requested"].includes(q.status);
  const convertible = open && q.status !== "rejected" && q.status !== "expired";
  const stops = request ? await locateStops(requestStops(request)) : null;
  return (
    <>
      <PageTitle title={`Quote ${q.number}`} subtitle={q.client_name} back="/app/search?kind=quotes" />
      <div className="space-y-3">
        <div className="rounded-2xl border border-line bg-card p-4">
          <p className="flex items-baseline justify-between gap-3 text-sm font-bold text-ink">
            <span>{quoteListStatus(q.status, q.job_id ? q.created_at : null, q.archived_at).label}</span>
            <span className="text-2xl font-extrabold">{formatGBP(q.total)}</span>
          </p>
          <p className="text-sm text-ink-soft">
            {q.title} · Created {formatDateNumericLondon(q.created_at)}
          </p>
        </div>
        {q.job_id ? <Link href={`/app/jobs/${q.job_id}`} className={primaryButton}><Briefcase size={18} aria-hidden /> Open job</Link> : null}
        {open && waiting ? (
          <ActionButton primary run={setQuoteStatusFromApp.bind(null, id, "approved")} confirm={`Mark quote ${q.number} as approved by the client?`}>
            <ThumbsUp size={18} aria-hidden /> Mark as approved
          </ActionButton>
        ) : null}
        {convertible ? (
          <Link href={`/app/new/job?quoteId=${id}`} className={q.status === "approved" ? primaryButton : outlineButton}>
            <Briefcase size={18} aria-hidden /> Convert to job
          </Link>
        ) : null}
        <div className="grid grid-cols-2 gap-2">
          {archived ? null : <SendDocument kind="quote" id={id} draft={draft} sent={Boolean(q.sent_at)} connected={Boolean(gmail)} />}
          <Link href={`/app/records/quote/${id}/edit`} className={outlineButton}><Pencil size={16} aria-hidden /> Edit</Link>
          <a href={`/q/${id}`} target="_blank" rel="noreferrer" className={outlineButton}><Eye size={16} aria-hidden /> Client view</a>
          <a href={`/q/${id}/pdf`} target="_blank" rel="noreferrer" className={outlineButton}><FileText size={16} aria-hidden /> PDF</a>
        </div>
        {stops ? (
          <>
            <StopsBox title="Collection address" stops={stops.collections} />
            <StopsBox title="Delivery address" stops={stops.deliveries} />
          </>
        ) : (
          <Box title="Property"><p className="text-sm text-ink">{q.property_address || "—"}</p></Box>
        )}
        <Box title="Move">
          <p className="text-sm font-semibold text-ink">
            {q.valid_until ? `${formatDateNumericLondon(q.valid_until)}${q.move_time ? ` at ${q.move_time}` : ""}` : "No move date"}
          </p>
        </Box>
        <LinesBox lines={q.lines} discount={q.discount} tax={q.tax} total={q.total}>
          {deposits.required || deposits.collected ? (
            <p className="mt-2 flex justify-between text-sm text-ink">
              <span>Deposit</span> <span>{formatGBP(deposits.collected)} of {formatGBP(deposits.required)} collected</span>
            </p>
          ) : null}
          {archived ? null : <Link href={`/app/records/quote/${id}/deposit`} className={`${outlineButton} mt-3`}><Banknote size={18} aria-hidden /> Collect deposit</Link>}
        </LinesBox>
        <Box title="Inventory list"><p className="whitespace-pre-wrap text-sm text-ink">{q.inventory?.trim() || request?.inventory_description?.trim() || "—"}</p></Box>
        <NotesBox kind="quote" id={id} notes={q.notes} />
        <LinkedRecords clientId={q.client_id} requestId={q.request_id} quoteId={id} current={id} />
        <div className="grid grid-cols-2 gap-2">
          {open && ["sent", "changes_requested"].includes(q.status) ? (
            <ActionButton run={setQuoteStatusFromApp.bind(null, id, "rejected")} confirm={`Mark quote ${q.number} as declined?`}>Declined</ActionButton>
          ) : null}
          <ActionButton run={archiveQuoteFromApp.bind(null, id, !archived)}>{archived ? "Unarchive" : "Archive"}</ActionButton>
        </div>
      </div>
    </>
  );
}
