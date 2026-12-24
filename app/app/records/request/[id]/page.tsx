import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText, Pencil, Phone } from "lucide-react";
import { ActionButton } from "@/components/app/action-button";
import { LinkedRecords } from "@/components/app/linked-records";
import { PhotoGrid } from "@/components/app/photo-grid";
import { AddRequestPhotos } from "@/components/app/request-photos";
import { SendDocument } from "@/components/app/send-document";
import { StopsBox } from "@/components/app/stops-box";
import { outlineButton, primaryButton } from "@/components/app/styles";
import { Box, PageTitle } from "@/components/app/ui";
import { sendDraftFor } from "@/lib/app/forms";
import { archiveRequestFromApp } from "@/lib/app/funnel-actions";
import { ownsRecord } from "@/lib/app/office";
import { locateStops, requestStops } from "@/lib/app/queries";
import { requireManager } from "@/lib/auth/member";
import { getValidAccessToken } from "@/lib/email/google";
import { formatDateNumericLondon } from "@/lib/format";
import { getQuoteIdForRequest } from "@/lib/quotes/queries";
import { REQUEST_STATUS_META, requestListStatus } from "@/lib/requests/metrics";
import { getRequestDetail } from "@/lib/requests/queries";

export const dynamic = "force-dynamic";

export default async function AppRequest({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireManager();
  const { id } = await params;
  if (!(await ownsRecord(member, "request", id))) notFound();
  const [r, quoteId, draft, gmail] = await Promise.all([
    getRequestDetail(id), getQuoteIdForRequest(id), sendDraftFor("request", id), getValidAccessToken(member.companyId).catch(() => null),
  ]);
  if (!r) notFound();
  const stops = await locateStops(requestStops(r));
  const archived = r.status === "archived";
  const facts: [string, string][] = [
    ["Move date", r.move_date ? `${formatDateNumericLondon(r.move_date)}${r.move_time ? ` at ${r.move_time}` : ""}` : "Not set"],
    ["Service", r.service_names.join(", ") || "Not set"],
    ["Hours needed", r.estimated_hours.join(", ") || "Not set"],
    ["Packing service", r.needs_packing_service ? "Yes" : "No"],
    ["Boxes and materials", r.needs_packing_materials ? "Yes" : "No"],
  ];
  return (
    <>
      <PageTitle title={`Request ${r.number}`} subtitle={r.client_name} back="/app/search?kind=requests" />
      <div className="space-y-3">
        <p className="flex items-center justify-between rounded-2xl border border-line bg-card p-4 text-sm font-bold text-ink">
          <span>{REQUEST_STATUS_META[requestListStatus(r)].label}</span>
          <span className="text-ink-soft">Received {formatDateNumericLondon(r.submitted_at)}</span>
        </p>
        {quoteId ? (
          <Link href={`/app/records/quote/${quoteId}`} className={primaryButton}><FileText size={18} aria-hidden /> Open quote</Link>
        ) : (
          <Link href={`/app/new/quote?requestId=${id}`} className={primaryButton}><FileText size={18} aria-hidden /> Create quote</Link>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Link href={`/app/records/request/${id}/edit`} className={outlineButton}><Pencil size={16} aria-hidden /> Edit</Link>
          <SendDocument kind="request" id={id} draft={draft} sent={false} connected={Boolean(gmail)} />
          {r.client_phone ? <a href={`tel:${r.client_phone.replace(/[^+\d]/g, "")}`} className={outlineButton}><Phone size={16} aria-hidden /> Call</a> : null}
          <ActionButton run={archiveRequestFromApp.bind(null, id, !archived)}>{archived ? "Unarchive" : "Archive"}</ActionButton>
        </div>
        <StopsBox title="Collection address" stops={stops.collections} />
        <StopsBox title="Delivery address" stops={stops.deliveries} />
        <Box title="Move">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm text-ink">
            {facts.map(([label, value]) => (
              <div key={label} className="contents"><dt className="text-ink-soft">{label}</dt><dd className="text-right font-semibold">{value}</dd></div>
            ))}
          </dl>
        </Box>
        <Box title="Inventory list">
          <p className="whitespace-pre-wrap text-sm text-ink">{r.inventory_description.trim() || "—"}</p>
          {r.files.length ? (
            <div className="mt-3"><PhotoGrid small files={r.files.map((f) => ({ href: `/app/files/request/${f.id}`, name: f.file_name, image: true }))} /></div>
          ) : null}
          <AddRequestPhotos requestId={id} />
        </Box>
        <LinkedRecords clientId={r.client_id} requestId={id} current={id} />
      </div>
    </>
  );
}
