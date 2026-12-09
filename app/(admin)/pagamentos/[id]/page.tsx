import { notFound } from "next/navigation";
import { Wallet } from "lucide-react";
import { getPaymentDetail } from "@/lib/payments/queries";
import { PAYMENT_STATUS_LABEL } from "@/lib/payments/constants";
import { formatDateNumericLondon } from "@/lib/format";
import {
  PaymentAmount,
  PaymentClientCard,
  PaymentDetailsSection,
  PaymentHeaderActions,
} from "@/components/payments/payment-actions";
import { StatusPill } from "@/components/funnel/list-kit";

export const dynamic = "force-dynamic";

/** Payment page as Jobber shows it: status and buttons, amount, client card, then Details. */
export default async function PagamentoDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getPaymentDetail(id);
  if (!p) notFound();

  const appliedTo = [
    ...(p.quote_id ? [{ href: `/cotacoes/${p.quote_id}`, label: `Quote ${p.quote_number}` }] : []),
    ...p.allocations.map((a) => ({ href: `/faturas/${a.invoice_id}`, label: `Invoice ${a.number}` })),
  ];

  return (
    <div className="rounded-2xl bg-white">
      <div className="space-y-8 px-5 pb-8 pt-6 sm:px-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Wallet size={26} className="text-[#2c5f8a]" aria-hidden />
            <StatusPill
              badge="bg-emerald-50 text-emerald-800"
              dot="bg-emerald-500"
              label={PAYMENT_STATUS_LABEL[p.status] ?? p.status}
            />
            {p.receipt_sent_at ? (
              <span className="text-xs text-ink-mute">Receipt sent {formatDateNumericLondon(p.receipt_sent_at)}</span>
            ) : null}
          </div>
          <PaymentHeaderActions paymentId={p.id} />
        </div>

        <PaymentAmount paymentId={p.id} amount={p.amount} />

        <PaymentClientCard
          client={{
            id: p.client_id,
            firstName: p.client_first_name,
            lastName: p.client_last_name,
            companyName: p.client_company_name,
            status: p.client_status,
            line1: p.client_address_line1,
            line2: p.client_address_line2,
            phone: p.client_phone,
            email: p.client_email,
          }}
        />
      </div>

      <div className="border-t border-line px-5 pb-10 pt-10 sm:px-10">
        <PaymentDetailsSection
          paymentId={p.id}
          method={p.method}
          paidOn={p.paid_on}
          reference={p.reference}
          details={p.details}
          appliedTo={appliedTo}
        />
      </div>
    </div>
  );
}
