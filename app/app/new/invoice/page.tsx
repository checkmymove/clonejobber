import { InvoiceForm } from "@/components/app/invoice-form";
import { PageTitle } from "@/components/app/ui";
import { catalogChoices, clientChoices } from "@/lib/app/forms";
import { requireManager } from "@/lib/auth/member";
import { todayLondonInput } from "@/lib/format";
import { PAYMENT_TERMS } from "@/lib/invoices/status";

export const dynamic = "force-dynamic";

export default async function NewInvoice({ searchParams }: { searchParams: Promise<{ clientId?: string }> }) {
  const member = await requireManager();
  const { clientId } = await searchParams;
  const [clients, catalog] = await Promise.all([clientChoices(member), catalogChoices(member)]);
  return (
    <>
      <PageTitle title="New invoice" back={clientId ? `/app/clients/${clientId}` : "/app"} />
      <p className="-mt-2 mb-3 text-sm text-ink-soft">Invoicing a job? Open the job and tap Create invoice: its items come along.</p>
      <InvoiceForm
        clients={clients}
        initialClient={clients.find((c) => c.id === clientId) ?? null}
        catalog={catalog}
        terms={PAYMENT_TERMS.map((t) => ({ value: t.value, label: t.label }))}
        subject={`Invoice from ${member.companyName}`}
        today={todayLondonInput()}
      />
    </>
  );
}
