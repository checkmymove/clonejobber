import { notFound } from "next/navigation";
import { QuoteForm } from "@/components/app/quote-form";
import { PageTitle } from "@/components/app/ui";
import { amountInput, catalogChoices, clientChoices, lineInputs } from "@/lib/app/forms";
import { ownsRecord } from "@/lib/app/office";
import { requireManager } from "@/lib/auth/member";
import { toDateInput } from "@/lib/format";
import { getQuoteDetail } from "@/lib/quotes/queries";

export const dynamic = "force-dynamic";

export default async function EditQuote({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireManager();
  const { id } = await params;
  if (!(await ownsRecord(member, "quote", id))) notFound();
  const [q, clients, catalog] = await Promise.all([getQuoteDetail(id), clientChoices(member), catalogChoices(member)]);
  if (!q) notFound();
  return (
    <>
      <PageTitle title={`Edit quote ${q.number}`} subtitle={q.client_name} back={`/app/records/quote/${id}`} />
      <QuoteForm
        quoteId={id}
        clients={clients}
        initialClient={clients.find((c) => c.id === q.client_id) ?? null}
        catalog={catalog}
        values={{
          requestId: q.request_id ?? undefined, title: q.title, moveDate: toDateInput(q.valid_until), moveTime: q.move_time,
          inventory: q.inventory, propertyAddress: q.property_address, terms: q.message, notes: q.notes, lines: lineInputs(q.lines),
          amounts: { discount: amountInput(q.discount), tax: amountInput(q.tax), deposit: amountInput(q.deposit) },
        }}
      />
    </>
  );
}
