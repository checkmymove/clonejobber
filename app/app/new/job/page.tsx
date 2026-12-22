import { redirect } from "next/navigation";
import { JobForm, type JobFormValues } from "@/components/app/job-form";
import { PageTitle } from "@/components/app/ui";
import { amountInput, catalogChoices, clientChoices, lineInputs, teamChoices } from "@/lib/app/forms";
import { ownsRecord } from "@/lib/app/office";
import { requireManager } from "@/lib/auth/member";
import { formatDateNumericLondon, toDateInput } from "@/lib/format";
import { parseMoveClock } from "@/lib/funnel/engine";
import { PACKING_VISIT_TITLE, REMOVAL_VISIT_TITLE, estimatedMinutes } from "@/lib/jobs/visit-kinds";
import { getQuoteDetail } from "@/lib/quotes/queries";
import { getRequestDetail } from "@/lib/requests/queries";

export const dynamic = "force-dynamic";

const EMPTY: JobFormValues = {
  title: "", notes: "", propertyAddress: "", lines: [], amounts: { discount: "", tax: "" },
  visits: [{ title: "", heading: "Schedule" }], move: null,
};

export default async function NewJob({ searchParams }: { searchParams: Promise<{ quoteId?: string; clientId?: string }> }) {
  const member = await requireManager();
  const sp = await searchParams;
  const quote = sp.quoteId && (await ownsRecord(member, "quote", sp.quoteId)) ? await getQuoteDetail(sp.quoteId) : null;
  if (quote?.job_id) redirect(`/app/jobs/${quote.job_id}`);
  const [request, clients, catalog, team] = await Promise.all([
    quote?.request_id ? getRequestDetail(quote.request_id) : null,
    clientChoices(member), catalogChoices(member), teamChoices(member),
  ]);
  const date = toDateInput(quote?.valid_until ?? request?.move_date ?? null);
  const start = parseMoveClock(quote?.move_time || request?.move_time || "");
  const clientId = quote?.client_id ?? sp.clientId;
  // As on the desktop: packing takes the request's date and time; the removal is set by hand.
  const values: JobFormValues = quote
    ? {
        quoteId: quote.id, title: quote.title, notes: quote.notes, propertyAddress: quote.property_address, lines: lineInputs(quote.lines),
        amounts: { discount: amountInput(quote.discount), tax: amountInput(quote.tax) },
        visits: request?.needs_packing_service
          ? [
              { title: PACKING_VISIT_TITLE, heading: PACKING_VISIT_TITLE, values: { date, start } },
              { title: REMOVAL_VISIT_TITLE, heading: REMOVAL_VISIT_TITLE },
            ]
          : EMPTY.visits,
        minutes: estimatedMinutes(request?.estimated_hours ?? []),
        move: date ? { date, start, label: `${formatDateNumericLondon(date)}${start ? ` at ${start}` : ""}` } : null,
      }
    : EMPTY;
  return (
    <>
      <PageTitle
        title={quote ? "Convert to job" : "New job"}
        subtitle={quote ? `From quote ${quote.number}` : undefined}
        back={quote ? `/app/records/quote/${quote.id}` : clientId ? `/app/clients/${clientId}` : "/app"}
      />
      <JobForm clients={clients} initialClient={clients.find((c) => c.id === clientId) ?? null} values={values} catalog={catalog} team={team} />
    </>
  );
}
