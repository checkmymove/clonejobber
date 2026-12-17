import Link from "next/link";
import { ClickableRow } from "@/components/clickable-row";
import { formatDateNumericLondon, formatGBP, formatPounds } from "@/lib/format";
import { getCompanyId } from "@/lib/company";
import { getAccountTotals, getPaymentMetrics, listPayments, rangeBounds, type PaymentRow } from "@/lib/payments/queries";
import {
  PAYMENT_KIND_LABEL,
  PAYMENT_METHODS,
  PAYMENT_STATUS_LABEL,
  accountLabel,
  paymentMethodLabel,
} from "@/lib/payments/constants";
import { listPaymentAccounts } from "@/lib/finance/accounts";
import { PAYMENT_RANGE_OPTIONS, previousBounds, rangeLabel } from "@/lib/finance/ranges";
import { EmptyState } from "@/components/ui";
import { FilterBar, KpiCard, SortTh, StatusDot, listHref } from "@/components/funnel/list-kit";
import { FinanceHeader } from "@/components/finance/finance-header";

export const dynamic = "force-dynamic";

type Params = { q?: string; method?: string; kind?: string; range?: string; sort?: string; dir?: string };

function trendPct(current: number | null, previous: number | null): number | null {
  if (current == null || !previous) return null;
  return ((current - previous) / previous) * 100;
}

function sortPayments(rows: PaymentRow[], sort: string | undefined, dir: string | undefined): PaymentRow[] {
  if (!sort) return rows;
  const sign = dir === "asc" ? 1 : -1;
  const by: Record<string, (a: PaymentRow, b: PaymentRow) => number> = {
    client: (a, b) => a.client_name.localeCompare(b.client_name),
    date: (a, b) => a.paid_on.localeCompare(b.paid_on),
    method: (a, b) =>
      paymentMethodLabel(a.method, a.account).localeCompare(paymentMethodLabel(b.method, b.account)),
    amount: (a, b) => a.amount - b.amount,
  };
  const cmp = by[sort];
  return cmp ? [...rows].sort((a, b) => sign * cmp(a, b)) : rows;
}

export default async function PagamentosPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const companyId = await getCompanyId();
  // Bank boxes: the Date filter's period, or the past 30 days while it is All.
  const listBounds = rangeBounds(params.range);
  const boxBounds = listBounds ?? rangeBounds("30d")!;
  const boxPeriod = listBounds ? rangeLabel(params.range) : "Past 30 days";
  const [rows, metrics, banks, accounts] = companyId
    ? await Promise.all([
        listPayments(companyId, params),
        getPaymentMetrics(companyId),
        getAccountTotals(companyId, "bank_transfer", boxBounds, previousBounds(boxBounds)),
        listPaymentAccounts(companyId, { includeArchived: true }),
      ])
    : [[], null, [], []];
  const sorted = sortPayments(rows, params.sort, params.dir);
  const filtering = Boolean(params.q || params.method || params.kind || params.range);
  // Method filter: each method, and under bank transfer and card each of their accounts.
  const methodOptions = PAYMENT_METHODS.flatMap((m) => [
    { value: m.value, label: m.label },
    ...accounts
      .filter((a) => a.method === m.value && (a.active || a.payments > 0))
      .map((a) => ({ value: `account:${a.id}`, label: `\u00a0\u00a0\u00a0${accountLabel(a)}${a.active ? "" : " (archived)"}` })),
  ]);
  const bankHref = (accountId: string | null) =>
    listHref("/pagamentos", params, {
      method: accountId ? `account:${accountId}` : "none:bank_transfer",
      ...(listBounds ? {} : { range: "30d" }),
    });

  return (
    <div>
      <FinanceHeader
        tab="payments"
        action={
          <Link
            href="/pagamentos/novo"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-ink px-4 text-sm font-bold text-white hover:opacity-90"
          >
            + Record payment
          </Link>
        }
      />

      {metrics ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <KpiCard
            title="Collected"
            period="Past 30 days"
            hint="Payments and deposits recorded with a transaction date in the last 30 days."
            value={formatGBP(metrics.collected30)}
            trend={trendPct(metrics.collected30, metrics.collectedPrev30)}
            sub={`${metrics.count30} payment${metrics.count30 === 1 ? "" : "s"}`}
          />
          <KpiCard
            title="Invoice payment time"
            period="Past 30 days"
            hint="Average days from issued to paid, for invoices paid in the last 30 days."
            value={metrics.avgDaysToPaid == null ? "—" : `${Math.round(metrics.avgDaysToPaid)} days`}
            trend={trendPct(metrics.avgDaysToPaid, metrics.avgDaysToPaidPrev)}
            invertTrend
          />
          <KpiCard
            title="Invoices paid on time"
            period="Last 60 days"
            hint="Share of invoices paid on or before their due date, among invoices paid in the last 60 days."
            value={metrics.paidOnTimeRate == null ? "—" : `${Math.round(metrics.paidOnTimeRate * 100)}%`}
            trend={trendPct(metrics.paidOnTimeRate, metrics.paidOnTimeRatePrev)}
          />
        </div>
      ) : null}

      <div className="mt-6 mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-ink">Bank transfer by account</h2>
        <Link href="/pagamentos/metodos" className="text-sm font-semibold text-accent hover:underline">
          Manage bank accounts
        </Link>
      </div>
      {banks.length === 0 ? (
        <EmptyState>
          No bank accounts yet. Add them in Payment methods to see what each one received.
        </EmptyState>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {banks.map((b) => (
            <KpiCard
              key={b.account_id ?? "none"}
              title={b.account_id ? accountLabel(b) : "No account"}
              period={`${boxPeriod}${b.active ? "" : " · archived"}`}
              hint={
                b.account_id
                  ? "Bank transfer payments and deposits received in this account in the period."
                  : "Bank transfer payments recorded without an account (before accounts existed). Open one to choose its account."
              }
              value={formatGBP(b.amount)}
              trend={trendPct(b.amount, b.previous)}
              sub={`${b.count} payment${b.count === 1 ? "" : "s"}`}
              href={bankHref(b.account_id)}
            />
          ))}
        </div>
      )}

      <div className="mt-6 mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-ink">
          {filtering ? "Filtered payments" : "All payments"}{" "}
          <span className="font-medium text-ink-mute">({sorted.length} results)</span>
        </h2>
      </div>
      <FilterBar
        params={params}
        placeholder="Search payments..."
        selects={[
          {
            name: "kind",
            label: "Type",
            options: [
              { value: "payment", label: "Payment" },
              { value: "deposit", label: "Deposit" },
            ],
          },
          {
            name: "method",
            label: "Method",
            options: params.method?.startsWith("none:")
              ? [...methodOptions, { value: params.method, label: "No account" }]
              : methodOptions,
          },
          {
            name: "range",
            label: "Date",
            options: PAYMENT_RANGE_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
          },
        ]}
      />

      {sorted.length === 0 ? (
        <EmptyState>
          {filtering
            ? "No payments match these filters."
            : "No payments yet. Collect one from an invoice, or record a deposit on a quote."}
        </EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-card max-md:px-4">
          <table className="w-full fit-table table-fixed text-left text-sm">
            <colgroup>
              <col className="w-[28%]" />
              <col className="w-[14%]" />
              <col className="w-[14%]" />
              <col className="w-[16%]" />
              <col className="w-[14%]" />
              <col className="w-[14%]" />
            </colgroup>
            <thead>
              <tr className="border-b border-line text-xs font-semibold text-ink-mute">
                <SortTh label="Client" sortKey="client" base="/pagamentos" params={params} />
                <SortTh label="Payment date" sortKey="date" base="/pagamentos" params={params} />
                <th className="px-4 py-3 font-semibold">Payment status</th>
                <SortTh label="Method" sortKey="method" base="/pagamentos" params={params} />
                <th className="px-4 py-3 font-semibold">Type</th>
                <SortTh label="Amount" sortKey="amount" base="/pagamentos" params={params} align="right" />
              </tr>
            </thead>
            <tbody>
              {sorted.map((p) => {
                const href = `/pagamentos/${p.id}`;
                return (
                  <ClickableRow key={p.id} href={href}>
                    <td className="px-4 py-3.5">
                      <Link href={href} className="font-semibold break-words text-ink hover:underline">
                        {p.client_name}
                      </Link>
                      <p className="text-xs">
                        {p.quote_id ? (
                          <Link href={`/cotacoes/${p.quote_id}`} className="text-accent underline">
                            Quote {p.quote_number}
                          </Link>
                        ) : null}
                        {p.quote_id && p.invoices.length ? <span className="text-ink-mute"> / </span> : null}
                        {p.invoices.map((inv, i) => (
                          <span key={inv.id}>
                            {i ? <span className="text-ink-mute">, </span> : null}
                            <Link href={`/faturas/${inv.id}`} className="text-accent underline">
                              Invoice {inv.number}
                            </Link>
                          </span>
                        ))}
                      </p>
                    </td>
                    <td data-label="Date" className="px-4 py-3.5 text-ink-soft">{formatDateNumericLondon(p.paid_on)}</td>
                    <td className="px-4 py-3.5">
                      <StatusDot dot="bg-emerald-500" label={PAYMENT_STATUS_LABEL[p.status] ?? p.status} />
                    </td>
                    <td data-label="Method" className="px-4 py-3.5 text-ink-soft">
                      {paymentMethodLabel(p.method)}
                      {p.account ? <span className="block text-xs text-ink-mute">{accountLabel(p.account)}</span> : null}
                    </td>
                    <td className="px-4 py-3.5 text-ink-soft">{PAYMENT_KIND_LABEL[p.kind] ?? p.kind}</td>
                    <td className="px-4 py-3.5 text-right font-semibold text-ink">
                      {formatPounds(p.amount / 100)}
                    </td>
                  </ClickableRow>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
