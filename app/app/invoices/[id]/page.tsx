import Link from "next/link";
import { notFound } from "next/navigation";
import { Banknote, Eye, FileText } from "lucide-react";
import { ActionButton } from "@/components/app/action-button";
import { LinkedRecords } from "@/components/app/linked-records";
import { EditLines, NotesBox } from "@/components/app/record-sheets";
import { SendDocument } from "@/components/app/send-document";
import { outlineButton } from "@/components/app/styles";
import { Box, PageTitle } from "@/components/app/ui";
import { amountInput, catalogChoices, lineInputs, sendDraftFor } from "@/lib/app/forms";
import { setInvoiceStateFromApp } from "@/lib/app/funnel-actions";
import { getAppInvoice } from "@/lib/app/office";
import { requireManager } from "@/lib/auth/member";
import { getCrmClient } from "@/lib/clients/crm-queries";
import { getValidAccessToken } from "@/lib/email/google";
import { formatDateNumericLondon, formatGBP } from "@/lib/format";
import { getInvoiceTerms } from "@/lib/invoices/queries";
import { INVOICE_STATUS_META, paymentTermsLabel } from "@/lib/invoices/status";
import { paymentMethodLabel } from "@/lib/payments/constants";
import { listInvoicePayments } from "@/lib/payments/queries";
import { QUOTE_TERMS } from "@/lib/quotes/terms";

export const dynamic = "force-dynamic";

const tabClass = (current: boolean) =>
  `flex min-h-11 items-center justify-center border-b-2 text-sm font-bold ${current ? "border-accent text-accent" : "border-transparent text-ink-soft"}`;

export default async function AppInvoice({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const member = await requireManager();
  const [{ id }, { tab }] = await Promise.all([params, searchParams]);
  const inv = await getAppInvoice(member, id);
  if (!inv) notFound();
  const [payments, terms, draft, client, catalog, gmail] = await Promise.all([
    listInvoicePayments(id),
    getInvoiceTerms(inv.message, inv.quote_id, QUOTE_TERMS),
    sendDraftFor("invoice", id),
    getCrmClient(inv.client_id),
    catalogChoices(member),
    getValidAccessToken(member.companyId).catch(() => null),
  ]);
  const meta = INVOICE_STATUS_META[inv.list_status];
  const open = ["draft", "awaiting_payment", "past_due"].includes(inv.list_status) && inv.balance > 0;
  const unsettled = ["draft", "sent", "overdue"].includes(inv.status);
  const notes = tab === "notes";
  const rows: [string, string][] = [
    ["Subtotal", formatGBP(inv.subtotal)],
    ...(inv.discount ? [["Discount", `-${formatGBP(inv.discount)}`] as [string, string]] : []),
    ...(inv.tax ? [["Tax", formatGBP(inv.tax)] as [string, string]] : []),
  ];

  return (
    <>
      <PageTitle title={`Invoice ${inv.number}`} subtitle={inv.client_name} back={inv.job_id ? `/app/jobs/${inv.job_id}` : "/app/search?kind=invoices"} />
      <div className="rounded-2xl border border-line bg-card p-4">
        <div className="flex items-start justify-between gap-3">
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${meta.badge}`}>{meta.label}</span>
          <p className="text-2xl font-extrabold text-ink">{formatGBP(inv.status === "cancelled" ? 0 : inv.balance)}</p>
        </div>
        <p className="mt-2 text-sm text-ink-soft">
          Issued {formatDateNumericLondon(inv.issued_on)} · Due {formatDateNumericLondon(inv.due_on)}
        </p>
        {inv.status === "cancelled" ? null : (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <SendDocument kind="invoice" id={id} draft={draft} sent={Boolean(inv.sent_at)} connected={Boolean(gmail)} />
            {open ? (
              <Link href={`/app/invoices/${id}/pay`} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-accent px-1 text-sm font-bold text-white">
                <Banknote size={18} aria-hidden /> Collect Payment
              </Link>
            ) : null}
          </div>
        )}
      </div>

      <nav aria-label="Invoice" className="my-3 grid grid-cols-2 border-b border-line">
        <Link replace href={`/app/invoices/${id}`} className={tabClass(!notes)}>Invoice</Link>
        <Link replace href={`/app/invoices/${id}?tab=notes`} className={tabClass(notes)}>Notes</Link>
      </nav>

      {notes ? (
        <NotesBox kind="invoice" id={id} notes={inv.notes} />
      ) : (
        <div className="space-y-3">
          <Box
            title="Product / Service"
            action={unsettled ? (
              <EditLines kind="invoice" id={id} lines={lineInputs(inv.lines)} amounts={{ discount: amountInput(inv.discount), tax: amountInput(inv.tax) }} catalog={catalog} />
            ) : null}
          >
            <p className="mb-2 text-sm font-bold text-ink">{inv.subject}</p>
            <ul className="space-y-2">
              {inv.lines.map((l, i) => (
                <li key={i} className="flex justify-between gap-3 text-sm text-ink">
                  <span className="min-w-0">
                    <span className="font-bold">{l.name}</span> × {l.quantity} at {formatGBP(l.unitPrice)}
                    {l.description ? <span className="block whitespace-pre-wrap text-ink-soft">{l.description}</span> : null}
                  </span>
                  <span className="shrink-0 font-semibold">{formatGBP(l.total)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1 border-t border-line pt-2 text-sm text-ink">
              {rows.map(([label, value]) => (
                <div key={label} className="flex justify-between"><dt>{label}</dt><dd>{value}</dd></div>
              ))}
              <div className="flex justify-between font-extrabold"><dt>Total</dt><dd>{formatGBP(inv.total)}</dd></div>
              {payments.map((p) => (
                <div key={`${p.payment_id}-${p.amount}`} className="flex justify-between text-ink-soft">
                  <dt>{p.kind === "deposit" ? "Deposit" : "Payment"} · {formatDateNumericLondon(p.paid_on)} · {paymentMethodLabel(p.method)}</dt>
                  <dd>-{formatGBP(p.amount)}</dd>
                </div>
              ))}
              <div className="flex justify-between border-t border-line pt-1 font-extrabold">
                <dt>Balance</dt><dd>{formatGBP(inv.status === "cancelled" ? 0 : inv.balance)}</dd>
              </div>
            </dl>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <a href={`/app/invoices/${id}/pdf`} target="_blank" rel="noreferrer" className={outlineButton}><FileText size={16} aria-hidden /> View PDF</a>
              <a href={`/i/${id}`} target="_blank" rel="noreferrer" className={outlineButton}><Eye size={16} aria-hidden /> Client view</a>
            </div>
          </Box>
          <Box title="Contract / Disclaimer">
            <details>
              <summary className="cursor-pointer py-1 text-sm font-bold text-accent">Show terms</summary>
              <p className="mt-2 whitespace-pre-wrap text-sm text-ink">{terms}</p>
            </details>
          </Box>
          <Box title="Overview">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm text-ink">
              <dt className="text-ink-soft">Invoice</dt><dd className="text-right font-bold">{inv.number}</dd>
              <dt className="text-ink-soft">Issued</dt><dd className="text-right">{formatDateNumericLondon(inv.issued_on)}</dd>
              <dt className="text-ink-soft">Payment due</dt><dd className="text-right">{paymentTermsLabel(inv.payment_terms)}</dd>
              <dt className="text-ink-soft">Ask for a review</dt><dd className="text-right">{client?.ask_for_review ? "Yes" : "No"}</dd>
            </dl>
          </Box>
          <Box title="Client">
            <Link href={`/app/clients/${inv.client_id}`} className="text-[15px] font-bold text-accent underline">{inv.client_name}</Link>
          </Box>
          <LinkedRecords clientId={inv.client_id} quoteId={inv.quote_id} jobId={inv.job_id} invoiceId={id} current={id} />
          <div className="grid grid-cols-2 gap-2">
            {inv.status === "draft" ? <ActionButton run={setInvoiceStateFromApp.bind(null, id, "mark_sent")}>Mark as sent</ActionButton> : null}
            {unsettled ? (
              <ActionButton run={setInvoiceStateFromApp.bind(null, id, "close")} confirm={`Close invoice ${inv.number} as paid, without recording a payment?`}>Close invoice</ActionButton>
            ) : null}
            {inv.status !== "draft" && unsettled && inv.balance > 0 ? (
              <ActionButton run={setInvoiceStateFromApp.bind(null, id, "bad_debt")} confirm={`Write off the balance of invoice ${inv.number} as bad debt?`}>Bad debt</ActionButton>
            ) : null}
            {unsettled ? (
              <ActionButton run={setInvoiceStateFromApp.bind(null, id, "void")} confirm={`Void invoice ${inv.number}?`}>Void</ActionButton>
            ) : inv.status === "cancelled" ? null : (
              <ActionButton run={setInvoiceStateFromApp.bind(null, id, "reopen")} confirm={`Re-open invoice ${inv.number}?`}>Re-open</ActionButton>
            )}
          </div>
        </div>
      )}
    </>
  );
}
