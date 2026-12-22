import { QuoteForm } from "@/components/app/quote-form";
import { PageTitle } from "@/components/app/ui";
import { catalogChoices, clientChoices } from "@/lib/app/forms";
import { ownsRecord } from "@/lib/app/office";
import { requireManager } from "@/lib/auth/member";
import { getQuotePrefillFromRequest } from "@/lib/quotes/queries";
import { QUOTE_TERMS } from "@/lib/quotes/terms";

export const dynamic = "force-dynamic";

/** From a request, everything it knows is filled in; otherwise the form starts empty. */
export default async function NewQuote({ searchParams }: { searchParams: Promise<{ requestId?: string; clientId?: string }> }) {
  const member = await requireManager();
  const sp = await searchParams;
  const requestId = sp.requestId && (await ownsRecord(member, "request", sp.requestId)) ? sp.requestId : null;
  const [prefill, clients, catalog] = await Promise.all([
    requestId ? getQuotePrefillFromRequest(requestId) : null,
    clientChoices(member),
    catalogChoices(member),
  ]);
  const clientId = prefill?.clientId ?? sp.clientId;
  const collection = prefill?.collection?.address ?? "";
  // A service from Products & services brings its price along.
  const priceOf = new Map(catalog.map((c) => [c.name.trim().toLowerCase(), c.price]));
  return (
    <>
      <PageTitle title="New quote" back={requestId ? `/app/records/request/${requestId}` : clientId ? `/app/clients/${clientId}` : "/app"} />
      <QuoteForm
        quoteId={null}
        clients={clients}
        initialClient={clients.find((c) => c.id === clientId) ?? null}
        catalog={catalog}
        values={{
          requestId: requestId ?? undefined, title: prefill?.title ?? "", moveDate: prefill?.moveDate ?? "", moveTime: prefill?.moveTime ?? "",
          inventory: prefill?.inventory ?? "", propertyAddress: collection === "—" ? "" : collection, terms: QUOTE_TERMS, notes: "",
          lines: (prefill?.lines ?? []).map((l) => ({ ...l, unitPrice: l.unitPrice || (priceOf.get(l.name.trim().toLowerCase()) ?? "") })),
          amounts: { discount: "", tax: "", deposit: "" },
        }}
      />
    </>
  );
}
