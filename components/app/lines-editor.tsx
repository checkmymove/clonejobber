"use client";

import { Plus, Trash2 } from "lucide-react";
import { Box, Field, areaClass, inputClass, outlineButton } from "@/components/app/ui";
import { formatGBP } from "@/lib/format";
import { lineTotalPence, parseGbpToPence, parseQty, type LineInput } from "@/lib/funnel/money";

export type AppLine = { key: number; name: string; qty: string; unitPrice: string; description: string };
export type Amounts = { discount: string; tax: string; deposit?: string };
export type CatalogChoice = { id: string; name: string; description: string; price: string };

let next = 0;
export const toLines = (lines: { name: string; qty: string; unitPrice: string; description?: string }[]): AppLine[] =>
  (lines.length ? lines : [{ name: "", qty: "1", unitPrice: "" }]).map((l) => ({ description: "", ...l, key: next++ }));
export const fromLines = (lines: AppLine[]): LineInput[] =>
  lines.map(({ name, qty, unitPrice, description }) => ({ name, qty, unitPrice, description }));

/** Products & services of a quote, job or invoice, with the totals under them. */
export function LinesEditor({
  lines,
  onLines,
  amounts,
  onAmounts,
  catalog,
}: {
  lines: AppLine[];
  onLines: (lines: AppLine[]) => void;
  amounts: Amounts;
  onAmounts: (amounts: Amounts) => void;
  catalog: CatalogChoice[];
}) {
  const change = (key: number, patch: Partial<AppLine>) => onLines(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const subtotal = lines.reduce((sum, l) => sum + lineTotalPence(parseQty(l.qty) ?? 0, parseGbpToPence(l.unitPrice) ?? 0), 0);
  const total = Math.max(0, subtotal - (parseGbpToPence(amounts.discount) ?? 0) + (parseGbpToPence(amounts.tax) ?? 0));

  const add = (id: string) => {
    const item = catalog.find((c) => c.id === id);
    if (!item) return;
    const line = { key: next++, name: item.name, qty: "1", unitPrice: item.price, description: item.description };
    const blank = lines.findIndex((l) => !l.name.trim() && !l.unitPrice.trim() && !l.description.trim());
    onLines(blank < 0 ? [...lines, line] : lines.map((l, i) => (i === blank ? line : l)));
  };

  return (
    <Box title="Products & services">
      {catalog.length ? (
        <select aria-label="Add from Products & services" value="" onChange={(e) => add(e.target.value)} className={inputClass}>
          <option value="">Add from the list…</option>
          {catalog.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      ) : null}
      <ul className="divide-y divide-line">
        {lines.map((l, i) => (
          <li key={l.key} className="space-y-3 py-4">
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <Field label={`Item ${i + 1}`}>
                  <input value={l.name} onChange={(e) => change(l.key, { name: e.target.value })} className={inputClass} />
                </Field>
              </div>
              {lines.length > 1 ? (
                <button type="button" aria-label={`Remove item ${i + 1}`} onClick={() => onLines(lines.filter((x) => x.key !== l.key))} className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-line text-rose-700">
                  <Trash2 size={18} />
                </button>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Quantity">
                <input inputMode="decimal" value={l.qty} onChange={(e) => change(l.key, { qty: e.target.value })} className={inputClass} />
              </Field>
              <Field label="Unit price (£)">
                <input inputMode="decimal" value={l.unitPrice} placeholder="0.00" onChange={(e) => change(l.key, { unitPrice: e.target.value })} className={inputClass} />
              </Field>
            </div>
            <Field label="Description">
              <textarea value={l.description} rows={3} onChange={(e) => change(l.key, { description: e.target.value })} className={areaClass} />
            </Field>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => onLines([...lines, ...toLines([])])} className={outlineButton}>
        <Plus size={16} aria-hidden /> Add item
      </button>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Field label="Discount (£)">
          <input inputMode="decimal" value={amounts.discount} placeholder="0.00" onChange={(e) => onAmounts({ ...amounts, discount: e.target.value })} className={inputClass} />
        </Field>
        <Field label="VAT (£)">
          <input inputMode="decimal" value={amounts.tax} placeholder="0.00" onChange={(e) => onAmounts({ ...amounts, tax: e.target.value })} className={inputClass} />
        </Field>
        {amounts.deposit === undefined ? null : (
          <Field label="Required deposit (£)">
            <input inputMode="decimal" value={amounts.deposit} placeholder="0.00" onChange={(e) => onAmounts({ ...amounts, deposit: e.target.value })} className={inputClass} />
          </Field>
        )}
      </div>
      <p className="mt-4 flex justify-between border-t border-line pt-3 text-base font-extrabold text-ink">
        <span>Total</span> <span>{formatGBP(total)}</span>
      </p>
    </Box>
  );
}
