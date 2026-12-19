import { notFound } from "next/navigation";
import { listClientsForSelect } from "@/lib/clients/queries";
import { COMPANY_SLUG, getCompanyId } from "@/lib/company";
import { getActiveServices } from "@/lib/requests/company";
import { penceToInput, toDateInput } from "@/lib/format";
import { getQuoteDetail, listRequestInventoryFiles } from "@/lib/quotes/queries";
import { NewQuoteForm } from "@/components/quotes/new-quote-form";

export const dynamic = "force-dynamic";

export default async function EditCotacaoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const q = await getQuoteDetail(id);
  if (!q) notFound();

  const companyId = await getCompanyId();
  const [clients, requestServices] = await Promise.all([
    listClientsForSelect(COMPANY_SLUG),
    companyId ? getActiveServices(companyId) : [],
  ]);
  const files = q.request_id ? await listRequestInventoryFiles(q.request_id) : [];

  return (
    <div className="min-h-[calc(100dvh-6.5rem)] rounded-2xl bg-white px-6 py-8 sm:px-10">
      <div>
        <NewQuoteForm
          clients={clients}
          requestServices={requestServices}
          quoteId={q.id}
          requestId={q.request_id ?? undefined}
          initialClientId={q.client_id}
          initialTitle={q.title}
          initialMoveDate={toDateInput(q.valid_until)}
          initialMoveTime={q.move_time}
          initialMessage={q.message}
          initialNotes={q.notes}
          initialInventory={q.inventory}
          initialFiles={files}
          initialCollection={q.collection}
          initialDelivery={q.delivery}
          initialPacking={q.packing}
          initialPropertyAddress={q.property_address}
          initialDiscount={q.discount ? penceToInput(q.discount) : ""}
          initialTax={q.tax ? penceToInput(q.tax) : ""}
          initialDeposit={q.deposit ? penceToInput(q.deposit) : ""}
          initialLines={q.lines.map((l) => ({
            name: l.name,
            description: l.description,
            qty: String(l.quantity),
            unitPrice: penceToInput(l.unitPrice),
          }))}
        />
      </div>
    </div>
  );
}
