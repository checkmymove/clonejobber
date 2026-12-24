import { Box } from "@/components/app/ui";
import { formatGBP } from "@/lib/format";
import type { ParsedLine } from "@/lib/funnel/money";

/** Products & services with their totals, for managers only: it shows prices. */
export function LinesBox({
  lines,
  discount,
  tax,
  total,
  action,
  children,
}: {
  lines: ParsedLine[];
  discount: number;
  tax: number;
  total: number;
  action?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <Box title="Products & services" action={action}>
      {lines.length === 0 ? <p className="text-sm text-ink-soft">No items yet.</p> : null}
      <ul className="divide-y divide-line">
        {lines.map((l, i) => (
          <li key={i} className="flex justify-between gap-3 py-3 text-sm text-ink first:pt-0 last:pb-0">
            <span className="min-w-0">
              <span className="font-bold">{l.name}</span> × {l.quantity} at {formatGBP(l.unitPrice)}
              {l.description ? <span className="block whitespace-pre-wrap text-ink-soft">{l.description}</span> : null}
            </span>
            <span className="shrink-0 font-semibold">{formatGBP(l.total)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-3 space-y-1 border-t border-line pt-2 text-sm text-ink">
        {discount ? <div className="flex justify-between"><dt>Discount</dt><dd>-{formatGBP(discount)}</dd></div> : null}
        {tax ? <div className="flex justify-between"><dt>VAT</dt><dd>{formatGBP(tax)}</dd></div> : null}
        <div className="flex justify-between font-extrabold"><dt>Total</dt><dd>{formatGBP(total)}</dd></div>
      </dl>
      {children}
    </Box>
  );
}
