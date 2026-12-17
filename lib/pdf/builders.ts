import "server-only";
import { sql } from "@/lib/db";
import { COMPANY_SLUG } from "@/lib/company";
import { formatDateNumericLondon, todayLondonInput } from "@/lib/format";
import { getInvoiceDetail, getInvoiceTerms } from "@/lib/invoices/queries";
import { deriveInvoiceStatus } from "@/lib/invoices/status";
import { getJobDetail, getJobTerms } from "@/lib/jobs/queries";
import { QUOTE_TERMS } from "@/lib/quotes/terms";
import { getQuoteDetail } from "@/lib/quotes/queries";
import { getPaymentDetail } from "@/lib/payments/queries";
import { paymentMethodLabel } from "@/lib/payments/constants";
import { encodeFileName } from "@/lib/email/mime";
import { moneyText, pdfFileName, renderDocumentPdf, type PdfRow } from "./document";

export type BuiltPdf = { bytes: Uint8Array; fileName: string; companyId: string };

async function companyName(): Promise<{ id: string; name: string }> {
  const rows = await sql<{ id: string; name: string }[]>`
    select id, name from companies where slug = ${COMPANY_SLUG} limit 1
  `;
  return rows[0] ?? { id: "", name: "" };
}

function date(value: string | Date | null | undefined): string {
  return value ? formatDateNumericLondon(value) : "—";
}

function addressLines(address: string): string[] {
  return address
    .split(/,\s*/)
    .map((part) => part.trim())
    .filter(Boolean)
    .reduce<string[]>((lines, part) => {
      // Two address parts per line, like Jobber's recipient block.
      const last = lines[lines.length - 1];
      if (last && !last.includes(",")) lines[lines.length - 1] = `${last}, ${part}`;
      else lines.push(part);
      return lines;
    }, []);
}

export async function buildQuotePdf(quoteId: string): Promise<BuiltPdf | null> {
  const q = await getQuoteDetail(quoteId);
  if (!q) return null;
  const totals: PdfRow[] = [
    { label: "Subtotal", value: moneyText(q.subtotal) },
    ...(q.discount ? [{ label: "Discount", value: `-${moneyText(q.discount)}` }] : []),
    ...(q.tax ? [{ label: "Tax", value: moneyText(q.tax) }] : []),
    { label: "Total", value: moneyText(q.total), strong: true },
    ...(q.deposit ? [{ label: "Required deposit", value: moneyText(q.deposit) }] : []),
  ];
  const bytes = await renderDocumentPdf({
    // Same rules as Preview as Client: no internal number or title, "Client - Name".
    heading: "",
    title: "",
    companyName: q.company_name,
    recipientName: `Client - ${q.client_name}`,
    recipientLines: [...addressLines(q.client_address), q.client_phone, q.client_email],
    facts: [
      { label: "Sent", value: date(q.sent_at ?? q.created_at) },
      { label: "Moving date", value: date(q.valid_until) },
      ...(q.move_time.trim() ? [{ label: "Moving time", value: q.move_time.trim() }] : []),
    ],
    headline: { label: "Total", value: moneyText(q.total) },
    lines: q.lines,
    showPrices: true,
    totals,
    note: [
      q.collection ? `Collection: ${q.collection.address}` : "",
      q.delivery ? `Delivery: ${q.delivery.address}` : "",
      "",
      "This quote is valid for the next 30 days, after which values may be subject to change.",
    ]
      .filter((line, index, all) => line || (index > 0 && all[index - 1]))
      .join("\n"),
    appendix: q.message.trim() ? { title: "Terms and conditions", body: q.message } : undefined,
  });
  return { bytes, fileName: pdfFileName("Quote", q.client_name), companyId: q.company_id };
}

export async function buildJobPdf(jobId: string): Promise<BuiltPdf | null> {
  const j = await getJobDetail(jobId);
  if (!j) return null;
  const [company, terms] = await Promise.all([companyName(), getJobTerms(j.instructions, j.quote_id, QUOTE_TERMS)]);
  const dated = j.visits
    .filter((v) => v.visit_date && !v.later)
    .map((v) => v.visit_date as string)
    .sort();
  const first = j.visits.find((v) => v.visit_date === dated[0]);
  const time = first && !first.anytime && first.start_time ? `${first.start_time}${first.end_time ? ` - ${first.end_time}` : ""}` : "";
  const bytes = await renderDocumentPdf({
    // Same as Preview as Client: no job number or title (Driver + Helper), "Client - Name".
    heading: "",
    title: "",
    companyName: company.name,
    recipientName: `Client - ${j.client_name}`,
    recipientLines: [...addressLines(j.pickup_address || j.client_address), j.client_phone, j.client_email],
    facts: [
      { label: "Scheduled", value: dated[0] ? date(dated[0]) : "Unscheduled" },
      ...(time ? [{ label: "Arrival time", value: time }] : []),
    ],
    lines: j.lines,
    showPrices: false,
    lineDate: dated[0] ? date(dated[0]) : undefined,
    // The job value approved on the quote, bottom right.
    totals: [{ label: "Total", value: moneyText(j.total), strong: true }],
    note: [
      j.pickup_address ? `Collection: ${j.pickup_address}` : "",
      j.delivery_address ? `Delivery: ${j.delivery_address}` : "",
      "",
      "We appreciate your trust and will be here in the future whenever you need our help!",
    ]
      .filter((line, index, all) => line || (index > 0 && all[index - 1]))
      .join("\n"),
    appendix: terms.trim() ? { title: "Terms and conditions", body: terms } : undefined,
  });
  return { bytes, fileName: pdfFileName("Job", j.client_name), companyId: company.id };
}

const INVOICE_NOTE = "Thank you for your business. Please contact us with any questions regarding this invoice.";

export async function buildInvoicePdf(invoiceId: string): Promise<BuiltPdf | null> {
  const inv = await getInvoiceDetail(invoiceId);
  if (!inv) return null;
  // Same terms the invoice page and its client view show.
  const [company, terms] = await Promise.all([companyName(), getInvoiceTerms(inv.message, inv.quote_id, QUOTE_TERMS)]);
  const status = deriveInvoiceStatus(inv.status, inv.due_on, todayLondonInput());
  const draft = inv.status === "draft";
  const totals: PdfRow[] = [
    { label: "Subtotal", value: moneyText(inv.subtotal) },
    ...(inv.discount ? [{ label: "Discount", value: `-${moneyText(inv.discount)}` }] : []),
    ...(inv.tax ? [{ label: "VAT", value: moneyText(inv.tax) }] : []),
    { label: "Total", value: moneyText(inv.total), strong: true },
    ...(inv.paid ? [{ label: "Payments", value: `-${moneyText(inv.paid)}` }] : []),
    { label: "Balance due", value: moneyText(inv.balance), strong: true },
  ];
  const bytes = await renderDocumentPdf({
    heading: `Invoice #${inv.number}`,
    title: "",
    companyName: company.name,
    recipientName: `Client - ${inv.client_name}`,
    recipientLines: addressLines(inv.client_address),
    facts: [
      { label: "Issued", value: draft ? date(todayLondonInput()) : date(inv.issued_on) },
      { label: "Due", value: draft ? "—" : date(inv.due_on) },
    ],
    headline: { label: "Total", value: moneyText(inv.total) },
    lines: inv.lines,
    showPrices: true,
    totals,
    note: INVOICE_NOTE,
    appendix: terms.trim() ? { title: "Terms and conditions", body: terms } : undefined,
    stamp: status === "paid" ? "PAID" : status === "past_due" ? "PAST DUE" : undefined,
  });
  return { bytes, fileName: pdfFileName("Invoice", inv.client_name), companyId: company.id };
}

/** Payment receipt: what was paid, how, and which invoices (or quote deposit) it went to. */
export async function buildReceiptPdf(paymentId: string): Promise<BuiltPdf | null> {
  const p = await getPaymentDetail(paymentId);
  if (!p) return null;
  const company = await companyName();
  const deposit = p.kind === "deposit";
  const applied = p.allocations.reduce((sum, a) => sum + a.amount, 0);
  const lines = [
    ...(deposit && p.quote_number && p.amount > applied
      ? [
          {
            name: `Deposit for Quote #${p.quote_number}`,
            description: "",
            quantity: 1,
            unitPrice: p.amount - applied,
            total: p.amount - applied,
          },
        ]
      : []),
    ...p.allocations.map((a) => ({
      name: `Invoice #${a.number}`,
      description: `Invoice total ${moneyText(a.total)} · balance ${moneyText(a.balance)}`,
      quantity: 1,
      unitPrice: a.amount,
      total: a.amount,
    })),
  ];
  const bytes = await renderDocumentPdf({
    heading: deposit ? "Deposit receipt" : "Payment receipt",
    title: "",
    companyName: company.name,
    recipientName: p.client_name,
    recipientLines: [...addressLines(p.client_address), p.client_phone ?? "", p.client_email ?? ""].filter(Boolean),
    facts: [
      { label: "Paid on", value: date(p.paid_on) },
      { label: "Method", value: paymentMethodLabel(p.method, p.account) },
      ...(p.reference ? [{ label: "Reference", value: p.reference }] : []),
    ],
    headline: { label: "Amount paid", value: moneyText(p.amount) },
    lines,
    showPrices: true,
    totals: [{ label: "Amount paid", value: moneyText(p.amount), strong: true }],
    note: [p.details.trim(), "Thank you for your payment. Please keep this receipt for your records."]
      .filter(Boolean)
      .join("\n\n"),
    stamp: "PAID",
  });
  return { bytes, fileName: pdfFileName("Receipt", p.client_name), companyId: company.id };
}

const asciiName = (name: string) => name.normalize("NFD").replace(/[^\x20-\x7e]/g, "");

export function pdfDownload(pdf: BuiltPdf, disposition: "attachment" | "inline" = "attachment"): Response {
  return new Response(Buffer.from(pdf.bytes), {
    status: 200,
    headers: {
      "content-type": "application/pdf",
      // Headers are ASCII: the plain name drops accents, filename* keeps them.
      "content-disposition": `${disposition}; filename="${asciiName(pdf.fileName)}"; filename*=UTF-8''${encodeFileName(pdf.fileName)}`,
      "cache-control": "private, no-store",
    },
  });
}
