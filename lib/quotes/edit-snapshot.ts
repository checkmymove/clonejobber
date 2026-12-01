import { penceToInput, toDateInput } from "@/lib/format";
import type { QuoteDetail } from "@/lib/quotes/queries";
import type { QuoteEditSnapshot } from "@/components/quotes/quote-inline-cards";

export function quoteLinesFromPence(
  lines: { name: string; description: string; quantity: number; unitPrice: number }[],
) {
  return lines.map((line, index) => ({
    id: `quote-line-${index}`,
    name: line.name,
    description: line.description,
    qty: String(line.quantity),
    price: penceToInput(line.unitPrice),
  }));
}

/** What the quote's inline cards edit (quote page and the quote → job form). */
export function quoteSnapshotFromDetail(q: QuoteDetail): QuoteEditSnapshot {
  return {
    id: q.id,
    clientId: q.client_id,
    requestId: q.request_id ?? undefined,
    title: q.title,
    message: q.message,
    notes: q.notes,
    validUntil: toDateInput(q.valid_until),
    moveTime: q.move_time ?? "",
    inventory: q.inventory ?? "",
    discount: penceToInput(q.discount),
    tax: penceToInput(q.tax),
    deposit: penceToInput(q.deposit),
    recipient: q.client_email,
    source: q.request_number ?? "Direct",
    subtotal: q.subtotal,
    total: q.total,
    depositPence: q.deposit,
    discountPence: q.discount,
    taxPence: q.tax,
    lines: quoteLinesFromPence(q.lines),
  };
}
