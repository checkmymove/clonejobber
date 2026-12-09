"use client";

import { useEffect, useMemo, useState } from "react";
import { Receipt } from "lucide-react";
import { CardIcon } from "@/components/card-icon";
import { InlineEditCard, LineFields, newDraftLine, type DraftLine } from "@/components/inline-edit-card";
import { LineItemsTable, TotalsList, type TotalRow } from "@/components/funnel/document-cards";
import { AddLineItemButton, type CatalogItem } from "@/components/quotes/quote-inline-cards";
import { TotalsBox, type TotalsDeposits } from "@/components/funnel/totals-box";
import { penceToInput } from "@/lib/format";
import { parseGbpToPence, type ParsedLine } from "@/lib/funnel/money";
import { saveInvoiceLinesAction } from "@/lib/invoices/actions";
import { saveJobLinesAction } from "@/lib/jobs/actions";

function toDraft(lines: ParsedLine[]): DraftLine[] {
  return lines.map((l, i) => ({
    id: `saved-${i}`,
    name: l.name,
    description: l.description,
    qty: String(l.quantity),
    price: penceToInput(l.unitPrice),
  }));
}

/** Subtotal of the lines being edited, in pence. */
function draftSubtotal(lines: DraftLine[]): number {
  return lines.reduce((sum, l) => {
    const qty = Number(l.qty.replace(",", ".")) || 0;
    return sum + Math.round(qty * (parseGbpToPence(l.price) ?? 0));
  }, 0);
}

type Adjust = { discount: number; tax: number; deposit: number };

/**
 * Product / Service on the job and invoice pages. The pencil opens quantity, price and
 * description right here (the timer never changes them), so 5h quoted can become 8h
 * without leaving the page. On the job, the totals box (as on the quote) sits under the
 * lines while editing: Discount, Tax, Total and the deposit, saved with the lines.
 */
export function LineItemsInlineCard({
  kind,
  id,
  lines,
  totals,
  catalog = [],
  note,
  adjust,
}: {
  /** Job: discount and tax (pence) and the quote's deposits, editable under the lines. */
  adjust?: { discount: number; tax: number; deposits: TotalsDeposits | null };
  kind: "job" | "invoice";
  id: string;
  lines: ParsedLine[];
  totals: TotalRow[];
  catalog?: CatalogItem[];
  /** Shown above the fields while editing (e.g. the job already has an invoice). */
  note?: string;
}) {
  const saved = useMemo(() => toDraft(lines), [lines]);
  const [draft, setDraft] = useState(saved);
  useEffect(() => setDraft(saved), [saved]);
  const savedAdjust = useMemo<Adjust | null>(
    () => (adjust ? { discount: adjust.discount, tax: adjust.tax, deposit: adjust.deposits?.required ?? 0 } : null),
    [adjust?.discount, adjust?.tax, adjust?.deposits?.required],
  );
  const [adjustDraft, setAdjustDraft] = useState(savedAdjust);
  useEffect(() => setAdjustDraft(savedAdjust), [savedAdjust]);

  // Like the quote: "Add line item" opens a blank line whose Service box lists the catalog.
  const addLine = (start: () => void) => {
    setDraft([...saved, newDraftLine()]);
    start();
  };

  return (
    <InlineEditCard
      className="h-fit p-5 xl:col-span-2"
      title="Product / Service"
      icon={<CardIcon icon={Receipt} tone="blue" boxed />}
      fitContent
      stickyHeader
      onCancel={() => {
        setDraft(saved);
        setAdjustDraft(savedAdjust);
      }}
      onSave={() => {
        const input = draft.map((l) => ({ name: l.name, description: l.description, qty: l.qty, unitPrice: l.price }));
        if (kind === "invoice") return saveInvoiceLinesAction(id, input);
        return saveJobLinesAction(
          id,
          input,
          adjustDraft
            ? {
                discount: adjustDraft.discount,
                tax: adjustDraft.tax,
                deposit: adjust?.deposits ? adjustDraft.deposit : undefined,
              }
            : {},
        );
      }}
      footer={(start) => <AddLineItemButton onClick={() => addLine(start)} />}
      view={
        <>
          <LineItemsTable lines={lines} />
          {adjust ? (
            <div className="ml-auto mt-4 w-full max-w-sm rounded-xl border border-line p-2">
              <TotalsBox
                readOnly
                subtotal={lines.reduce((sum, l) => sum + l.total, 0)}
                discount={adjust.discount}
                tax={adjust.tax}
                taxLabel="Tax (VAT)"
                deposits={adjust.deposits}
              />
            </div>
          ) : (
            <TotalsList totals={totals} className="mt-4 ml-auto max-w-sm border-t" />
          )}
        </>
      }
    >
      {note ? <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{note}</p> : null}
      <LineFields lines={draft} onChange={setDraft} catalog={catalog} />
      {adjustDraft && adjust ? (
        <div className="ml-auto mt-4 w-full max-w-sm rounded-xl border border-line p-2">
          <TotalsBox
            subtotal={draftSubtotal(draft)}
            discount={adjustDraft.discount}
            tax={adjustDraft.tax}
            taxLabel="Tax (VAT)"
            deposits={adjust.deposits ? { ...adjust.deposits, required: adjustDraft.deposit } : null}
            onCommit={(patch) => {
              setAdjustDraft({ ...adjustDraft, ...patch });
              return { ok: true };
            }}
          />
        </div>
      ) : null}
    </InlineEditCard>
  );
}
