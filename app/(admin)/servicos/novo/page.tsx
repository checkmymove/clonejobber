import { notFound, redirect } from "next/navigation";
import { listClientsForSelect } from "@/lib/clients/queries";
import { COMPANY_SLUG, getCompanyId } from "@/lib/company";
import { NewJobForm } from "@/components/jobs/new-job-form";
import { listTeam } from "@/lib/team/queries";
import { listCatalog } from "@/lib/products/queries";
import { getJobIdForQuote, getJobPrefillFromQuote } from "@/lib/jobs/queries";
import { isUuid } from "@/lib/funnel/validation";
import { penceToInput, toDateInput, todayLondonInput } from "@/lib/format";
import { parseMoveClock } from "@/lib/funnel/engine";
import { estimatedMinutes } from "@/lib/jobs/visit-kinds";
import { getQuoteDetail } from "@/lib/quotes/queries";
import { quoteSnapshotFromDetail } from "@/lib/quotes/edit-snapshot";
import { getRequestDetail } from "@/lib/requests/queries";
import { hasRemovalService, requestSnapshotFromDetail } from "@/lib/requests/edit-snapshot";
import { getActiveServices } from "@/lib/requests/company";
import { QuoteInventoryCard } from "@/components/quotes/quote-inline-cards";
import {
  PackingServiceCard,
  RemovalServiceCard,
  RequestLocationCard,
} from "@/components/requests/request-inline-cards";

export const dynamic = "force-dynamic";

export default async function NovoServicoPage({
  searchParams,
}: {
  searchParams: Promise<{ quoteId?: string; date?: string; clientId?: string }>;
}) {
  const sp = await searchParams;
  const [clients, team, catalog] = await Promise.all([
    listClientsForSelect(COMPANY_SLUG),
    listTeam(COMPANY_SLUG),
    getCompanyId().then(listCatalog),
  ]);
  const pickedDay = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : "";
  const visitDay = todayLondonInput();

  if (sp.quoteId) {
    if (!isUuid(sp.quoteId)) notFound();
    const existing = await getJobIdForQuote(sp.quoteId);
    if (existing) redirect(`/servicos/${existing}/editar`);
    const [prefill, quote] = await Promise.all([getJobPrefillFromQuote(sp.quoteId), getQuoteDetail(sp.quoteId)]);
    if (!prefill || !quote) notFound();
    const companyId = await getCompanyId();
    const [request, services] = await Promise.all([
      quote.request_id ? getRequestDetail(quote.request_id) : null,
      companyId ? getActiveServices(companyId) : [],
    ]);
    const linkedRequest =
      quote.request_id && request?.id === quote.request_id ? requestSnapshotFromDetail(request) : null;
    // The same boxes as the quote page, in place of the old text dump of the request.
    const quoteCards = (
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        {linkedRequest ? (
          <>
            <RequestLocationCard title="Collection address" snapshot={linkedRequest} kind="pickup" />
            <RequestLocationCard title="Delivery address" snapshot={linkedRequest} kind="delivery" />
            {hasRemovalService(linkedRequest) ? (
              <>
                <RemovalServiceCard snapshot={linkedRequest} services={services} half />
                <PackingServiceCard snapshot={linkedRequest} half />
              </>
            ) : (
              <PackingServiceCard snapshot={linkedRequest} />
            )}
          </>
        ) : null}
        <div className="min-w-0 xl:col-span-2">
          <QuoteInventoryCard
            snapshot={quoteSnapshotFromDetail(quote)}
            request={linkedRequest}
            files={linkedRequest ? request?.files : undefined}
          />
        </div>
      </div>
    );
    // Same Schedule box as the job page: packing inherits the request's date and time
    // (as on the job, the quote's move date when set), the removal service is set by hand.
    const moveVisit = prefill.visits[0];
    const client = clients.find((c) => c.id === prefill.clientId);
    const schedule = {
      packing: Boolean(linkedRequest?.needsPacking),
      defaults: {
        date: (moveVisit && !moveVisit.later ? moveVisit.date : "") || toDateInput(request?.move_date ?? null) || "",
        start: moveVisit?.start || parseMoveClock(request?.move_time ?? ""),
        durationMinutes: estimatedMinutes(request?.estimated_hours ?? []),
      },
      jobLabel: `${client ? `${client.first_name} ${client.last_name}`.trim() : "Client"} - ${prefill.title || "Job"}`,
    };
    return (
      <div className="min-h-[calc(100dvh-6.5rem)] rounded-2xl bg-white px-6 py-8 sm:px-10">
        <div>
          <NewJobForm
            clients={clients}
            team={team.filter((m) => m.active).map((m) => ({ id: m.id, name: m.name }))}
            catalog={catalog}
            schedule={schedule}
            quoteId={prefill.quoteId}
            requestId={prefill.requestId}
            initialClientId={prefill.clientId}
            initialPropertyAddress={quote.property_address || quote.collection?.address?.replace(/^—$/, "") || ""}
            initialTitle={prefill.title}
            initialNotes={prefill.notes}
            initialLines={prefill.lines}
            initialDiscount={prefill.discount}
            initialTax={prefill.tax}
            initialDeposit={prefill.deposit / 100}
            today={visitDay}
            quoteCards={quoteCards}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100dvh-6.5rem)] rounded-2xl bg-white px-6 py-8 sm:px-10">
      <div>
        <NewJobForm
          clients={clients}
          team={team.filter((m) => m.active).map((m) => ({ id: m.id, name: m.name }))}
          catalog={catalog}
          // No request behind it: one Schedule, left empty (the day picked on the calendar, if any).
          schedule={{ packing: false, defaults: { date: "", start: "", removalDate: pickedDay }, jobLabel: "Job" }}
          today={visitDay}
          initialClientId={sp.clientId && isUuid(sp.clientId) ? sp.clientId : undefined}
        />
      </div>
    </div>
  );
}
