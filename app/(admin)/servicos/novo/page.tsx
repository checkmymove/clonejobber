import { notFound, redirect } from "next/navigation";
import { listClientsForSelect } from "@/lib/clients/queries";
import { COMPANY_SLUG, getCompanyId } from "@/lib/company";
import { NewJobForm } from "@/components/jobs/new-job-form";
import { listTeam } from "@/lib/team/queries";
import { listCatalog } from "@/lib/products/queries";
import { getJobIdForQuote, getJobPrefillFromQuote } from "@/lib/jobs/queries";
import { isUuid } from "@/lib/funnel/validation";
import { penceToInput, todayLondonInput } from "@/lib/format";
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
  const visitDay = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : todayLondonInput();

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
    return (
      <div className="min-h-[calc(100dvh-6.5rem)] rounded-2xl bg-white px-6 py-8 sm:px-10">
        <div>
          <NewJobForm
            clients={clients}
            team={team}
            catalog={catalog}
            quoteId={prefill.quoteId}
            requestId={prefill.requestId}
            initialClientId={prefill.clientId}
            initialTitle={prefill.title}
            initialNotes={prefill.notes}
            initialVisits={prefill.visits}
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
          team={team}
          catalog={catalog}
          today={visitDay}
          initialClientId={sp.clientId && isUuid(sp.clientId) ? sp.clientId : undefined}
        />
      </div>
    </div>
  );
}
