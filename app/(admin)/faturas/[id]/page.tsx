import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDateNumericLondon, formatGBP, penceToInput } from "@/lib/format";
import { getInvoiceDetail, getInvoiceTerms } from "@/lib/invoices/queries";
import { QUOTE_TERMS } from "@/lib/quotes/terms";
import { InvoiceTermsCard } from "@/components/invoices/invoice-terms-card";
import { INVOICE_STATUS_META } from "@/lib/invoices/status";
import { getQuoteDeposits, listInvoicePayments } from "@/lib/payments/queries";
import { paymentMethodLabel } from "@/lib/payments/constants";
import { getClientFinancials } from "@/lib/clients/crm-queries";
import { SentCard } from "@/components/funnel/sent-card";
import { getRequestDetail } from "@/lib/requests/queries";
import { requestSnapshotFromDetail } from "@/lib/requests/edit-snapshot";
import {
  PackingServiceCard,
  RemovalServiceCard,
  RequestInventoryCard,
  RequestLocationCard,
} from "@/components/requests/request-inline-cards";
import { hasRemovalService } from "@/lib/requests/edit-snapshot";
import { ClientContactCard } from "@/components/funnel/client-contact-card";
import { FunnelHistoryCard } from "@/components/funnel/funnel-history-card";
import { getClientContact } from "@/lib/clients/queries";
import { getCompanyId } from "@/lib/company";
import { listProducts } from "@/lib/products/queries";
import { LineItemsInlineCard } from "@/components/funnel/line-items-inline-card";
import { getActiveServices } from "@/lib/requests/company";
import { InvoiceHeaderActions } from "@/components/invoices/invoice-actions";
import { NotesCard } from "@/components/funnel/notes-card";
import { StatusPill } from "@/components/funnel/list-kit";
import {
  LineItemsCard,
  type TotalRow,
} from "@/components/funnel/document-cards";
import { PageHeader } from "@/components/ui";
import { getFunnelMedia } from "@/lib/funnel/media";
import { MediaSidebar } from "@/components/funnel/media-sidebar";

export const dynamic = "force-dynamic";

export default async function InvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const inv = await getInvoiceDetail(id);
  if (!inv) notFound();

  const [payments, financials, request, client, companyId, deposits, terms] = await Promise.all([
    listInvoicePayments(id),
    getClientFinancials(inv.client_id),
    inv.linked_request_id ? getRequestDetail(inv.linked_request_id) : null,
    getClientContact(inv.client_id),
    getCompanyId(),
    inv.deposit_quote_id ? getQuoteDeposits(inv.deposit_quote_id) : null,
    getInvoiceTerms(inv.message, inv.quote_id, QUOTE_TERMS),
  ]);
  if (!client) notFound();
  const [services, media] = await Promise.all([
    companyId ? getActiveServices(companyId) : [],
    getFunnelMedia({
      companyId,
      requestId: inv.linked_request_id,
      quoteId: inv.deposit_quote_id ?? null,
      jobId: inv.job_id,
    }),
  ]);
  const catalog = (companyId ? await listProducts(companyId, "", "name", "asc") : []).map((p) => ({
    id: p.id,
    type: p.item_type,
    name: p.name,
    description: p.description,
    price: penceToInput(p.unit_price),
  }));

  const snapshot = request ? requestSnapshotFromDetail(request) : null;
  const meta = INVOICE_STATUS_META[inv.list_status];

  const totals: TotalRow[] = [
    { label: "Subtotal", value: formatGBP(inv.subtotal), muted: true },
    ...(inv.discount ? [{ label: "Discount", value: `-${formatGBP(inv.discount)}`, muted: true }] : []),
    ...(inv.tax ? [{ label: "VAT", value: formatGBP(inv.tax), muted: true }] : []),
    { label: "Total", value: formatGBP(inv.total), strong: true },
    ...payments.map((p) => ({
      label: (
        <Link href={`/pagamentos/${p.payment_id}`} className="text-accent underline">
          {p.kind === "deposit" ? "Deposit collected" : "Payment"} · {formatDateNumericLondon(p.paid_on)} ·{" "}
          {paymentMethodLabel(p.method)}
        </Link>
      ),
      value: `-${formatGBP(p.amount)}`,
      muted: true,
    })),
    ...(inv.bad_debt_amount
      ? [{ label: "Bad debt", value: `-${formatGBP(inv.bad_debt_amount)}`, muted: true }]
      : []),
    { label: "Invoice balance", value: formatGBP(inv.status === "cancelled" ? 0 : inv.balance), highlight: true },
    { label: "Account balance", value: formatGBP(financials.balancePence), muted: true },
  ];

  return (
    <div>
      <PageHeader
        title={`${inv.number} · ${inv.client_name}`}
        subtitle={inv.subject}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/faturas"
              className="inline-flex h-10 items-center rounded-xl border border-line bg-card px-4 text-sm font-bold text-ink hover:bg-cream"
            >
              ← Back
            </Link>
            <InvoiceHeaderActions
              invoiceId={inv.id}
              clientId={inv.client_id}
              status={inv.status}
              balance={inv.balance}
              paymentCount={payments.filter((p) => p.kind !== "deposit").length}
            />
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <StatusPill badge={meta.badge} dot={meta.dot} label={meta.label} />
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className="grid min-w-0 flex-1 grid-cols-1 items-start gap-4 xl:grid-cols-2">
          <ClientContactCard client={client} address={inv.client_address} addressLabel="Billing address" />
          <FunnelHistoryCard
            clientId={inv.client_id}
            jobId={inv.job_id}
            quoteId={inv.quote_id}
            invoiceId={inv.id}
            currentId={inv.id}
          />

          {snapshot && request ? (
            <>
              <RequestLocationCard title="Collection Information" snapshot={snapshot} kind="pickup" />
              <RequestLocationCard title="Delivery Information" snapshot={snapshot} kind="delivery" />
              <PackingServiceCard snapshot={snapshot} />
              {hasRemovalService(snapshot) ? <RemovalServiceCard snapshot={snapshot} services={services} /> : null}
            </>
          ) : null}

          {inv.status !== "cancelled" ? (
            <LineItemsInlineCard
              kind="invoice"
              id={inv.id}
              lines={inv.lines}
              totals={totals}
              catalog={catalog}
              adjust={{
                discount: inv.discount,
                tax: inv.tax,
                // Deposits collected are listed with the payments below, not twice.
                deposits: deposits ? { ...deposits, deposits: [] } : null,
                invoice: {
                  payments,
                  paid: inv.paid,
                  badDebt: inv.bad_debt_amount ?? 0,
                  balance: inv.balance,
                  accountBalance: financials.balancePence,
                },
              }}
            />
          ) : (
            <LineItemsCard lines={inv.lines} totals={totals} />
          )}

          {snapshot && request ? <RequestInventoryCard snapshot={snapshot} files={request.files} /> : null}
          <InvoiceTermsCard id={inv.id} terms={terms} />
          <NotesCard kind="invoice" id={inv.id} notes={inv.notes} />

          <SentCard kind="invoice" id={inv.id} />
        </div>
        <MediaSidebar media={media} />
      </div>
    </div>
  );
}
