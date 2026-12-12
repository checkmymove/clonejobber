import { TrendingUp } from "lucide-react";
import { CardIcon } from "@/components/card-icon";
import { CardTitle } from "@/components/funnel/document-cards";
import { Card } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatGBP } from "@/lib/format";

/** Closes Labour and Expenses on the job page: what the job cost and what is left. Amounts in pence. */
export function JobProfitCard({
  total,
  tax,
  labour,
  expenses,
  running,
}: {
  total: number;
  /** VAT inside the total: it is owed to HMRC, so it is not profit. */
  tax: number;
  labour: number;
  expenses: number;
  /** Someone is clocked in: labour is still going up. */
  running: boolean;
}) {
  const value = total - tax;
  const costs = labour + expenses;
  const profit = value - costs;
  const margin = value > 0 ? Math.round((profit / value) * 100) : null;
  const rows = [
    { label: tax ? "Job value (excl. VAT)" : "Job value", amount: formatGBP(value) },
    { label: "Labour", amount: formatGBP(-labour || 0) },
    { label: "Expenses", amount: formatGBP(-expenses || 0) },
    { label: "Total costs", amount: formatGBP(costs), strong: true },
  ];

  return (
    <Card className="h-fit p-5 xl:col-span-2">
      <CardTitle icon={<CardIcon icon={TrendingUp} tone="green" boxed />}>Job profit</CardTitle>
      <dl className="text-sm">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-4 border-b border-line py-2.5">
            <dt className={r.strong ? "font-semibold text-ink" : "text-ink-soft"}>{r.label}</dt>
            <dd className={cn("tabular-nums text-ink", r.strong && "font-semibold")}>{r.amount}</dd>
          </div>
        ))}
        <div className="flex items-end justify-between gap-4 pt-3">
          <dt>
            <span className="block text-base font-bold text-ink">Final profit</span>
            <span className="text-xs text-ink-mute">
              Job value − labour − expenses{running ? " · a clock is still running, so labour is still going up" : ""}
            </span>
          </dt>
          <dd className="text-right">
            <span className={cn("block text-2xl font-extrabold tabular-nums", profit >= 0 ? "text-emerald-700" : "text-rose-700")}>
              {formatGBP(profit)}
            </span>
            {margin !== null ? <span className="text-xs text-ink-mute">{margin}% of job value</span> : null}
          </dd>
        </div>
      </dl>
    </Card>
  );
}
