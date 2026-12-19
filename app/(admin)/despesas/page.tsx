import Link from "next/link";
import { EmptyState } from "@/components/ui";
import { KpiCard, SortTh, listHref } from "@/components/funnel/list-kit";
import { FinanceHeader } from "@/components/finance/finance-header";
import { FinanceFilters } from "@/components/finance/finance-filters";
import { AddExpenseButton, ExpenseEditorHost } from "@/components/finance/expense-editor";
import { SpendingTable } from "@/components/finance/spending-table";
import { COMPANY_SLUG, getCompanyId } from "@/lib/company";
import { formatGBP, todayLondonInput } from "@/lib/format";
import { EXPENSE_METHODS, EXPENSE_TYPES, categoryLabel, methodLabel } from "@/lib/expenses/constants";
import { listJobsForSpending, listSpending, spendingTotals, type SpendingRow } from "@/lib/finance/expenses";
import { previousBounds, rangeBounds, rangeLabel } from "@/lib/finance/ranges";
import { listTeam } from "@/lib/team/queries";

export const dynamic = "force-dynamic";

type Params = { method?: string; range?: string; from?: string; to?: string; type?: string; sort?: string; dir?: string };

const BASE = "/despesas";

function trendPct(current: number, previous: number): number | null {
  return previous ? ((current - previous) / previous) * 100 : null;
}

function sortRows(rows: SpendingRow[], sort: string | undefined, dir: string | undefined): SpendingRow[] {
  if (!sort) return rows;
  const sign = dir === "asc" ? 1 : -1;
  const by: Record<string, (a: SpendingRow, b: SpendingRow) => number> = {
    job: (a, b) => (a.client_name ?? "~").localeCompare(b.client_name ?? "~"),
    date: (a, b) => a.date.localeCompare(b.date),
    category: (a, b) =>
      (a.type === "labour" ? "Labour" : categoryLabel(a.category)).localeCompare(
        b.type === "labour" ? "Labour" : categoryLabel(b.category),
      ),
    method: (a, b) => methodLabel(a.method ?? "~").localeCompare(methodLabel(b.method ?? "~")),
    amount: (a, b) => a.amount - b.amount,
  };
  const cmp = by[sort];
  return cmp ? [...rows].sort((a, b) => sign * cmp(a, b)) : rows;
}

/**
 * Finance › Expenses: money going out. Expenses booked on jobs (job page › Expenses) and the
 * general ones added here, plus labour mirrored from Timesheets, split into Fixed, Labour and
 * Others. Filters are those of Jobber's Payouts tab: Method and Date.
 */
export default async function FinanceExpensesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const companyId = await getCompanyId();
  const today = todayLondonInput();
  const custom = { from: params.from, to: params.to };
  const listBounds = rangeBounds(params.range, today, custom);
  // Boxes: the Date filter's period, or the past 30 days while it is All.
  const boxBounds = listBounds ?? rangeBounds("30d", today)!;
  const boxPrevious = previousBounds(boxBounds);
  const boxPeriod = listBounds ? rangeLabel(params.range, custom) : "Past 30 days";

  const [listed, boxed, jobs, team] = companyId
    ? await Promise.all([
        listSpending(companyId, listBounds),
        listSpending(companyId, [boxPrevious[0], boxBounds[1]]),
        listJobsForSpending(companyId),
        listTeam(COMPANY_SLUG),
      ])
    : [[], [], [], []];

  if (listed === null || boxed === null) {
    return (
      <div>
        <FinanceHeader tab="expenses" />
        <EmptyState>
          Expenses need the latest database update. Run npm run migrate once and reload this page.
        </EmptyState>
      </div>
    );
  }

  const totals = spendingTotals(boxed, boxBounds, boxPrevious);
  const type = EXPENSE_TYPES.some((t) => t.key === params.type) ? params.type : undefined;
  const rows = sortRows(
    listed.filter((r) => (!params.method || r.method === params.method) && (!type || r.type === type)),
    params.sort,
    params.dir,
  );
  const shownTotal = rows.reduce((s, r) => s + r.amount, 0);
  const filtering = Boolean(params.method || params.range || type);
  // A box opens the list on its type and, while the Date filter is All, on the box's 30 days.
  const boxHref = (key?: string) =>
    listHref(BASE, params, { type: key, ...(listBounds ? {} : { range: "30d", from: undefined, to: undefined }) });
  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

  return (
    <div>
      <FinanceHeader tab="expenses" action={<AddExpenseButton />} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          title="Total spent"
          period={boxPeriod}
          hint="Fixed expenses, labour from Timesheets and every other expense in the period."
          value={formatGBP(totals.total.amount)}
          trend={trendPct(totals.total.amount, totals.total.previous)}
          invertTrend
          sub={count(totals.total.count, "line")}
          href={boxHref(undefined)}
        />
        <KpiCard
          title="Fixed"
          period={boxPeriod}
          hint="Costs of running the business whatever the work: rent, insurance, vehicle lease, software. Tick Fixed expense when adding one."
          value={formatGBP(totals.fixed.amount)}
          trend={trendPct(totals.fixed.amount, totals.fixed.previous)}
          invertTrend
          sub={count(totals.fixed.count, "expense")}
          href={boxHref("fixed")}
        />
        <KpiCard
          title="Labour"
          period={boxPeriod}
          hint="What the team earned on finished time entries (Timesheets): hours × each person's hourly rate."
          value={formatGBP(totals.labour.amount)}
          trend={trendPct(totals.labour.amount, totals.labour.previous)}
          invertTrend
          sub={count(totals.labour.count, "job day")}
          href={boxHref("labour")}
        />
        <KpiCard
          title="Others"
          period={boxPeriod}
          hint="Materials, fuel, food, tools and every other cost that is neither fixed nor labour, mostly from the jobs' Expenses."
          value={formatGBP(totals.others.amount)}
          trend={trendPct(totals.others.amount, totals.others.previous)}
          invertTrend
          sub={count(totals.others.count, "expense")}
          href={boxHref("others")}
        />
      </div>

      <div className="mt-6 mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-ink">
          {type ? `${EXPENSE_TYPES.find((t) => t.key === type)!.label} expenses` : filtering ? "Filtered expenses" : "All expenses"}{" "}
          <span className="font-medium text-ink-mute">({rows.length} results)</span>
        </h2>
        <p className="text-sm font-semibold text-ink-soft">
          Total <span className="text-ink">{formatGBP(shownTotal)}</span>
        </p>
      </div>
      <FinanceFilters
        base={BASE}
        params={params}
        methods={EXPENSE_METHODS.map((m) => ({ value: m.key, label: m.label }))}
      />
      {type ? (
        <p className="mb-3 text-sm text-ink-soft">
          Showing {EXPENSE_TYPES.find((t) => t.key === type)!.label.toLowerCase()} only.{" "}
          <Link href={listHref(BASE, params, { type: undefined })} className="font-semibold text-ink underline hover:text-accent">
            Show all types
          </Link>
        </p>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState>
          {filtering
            ? "No expenses match these filters."
            : "No expenses yet. Add them on a job (Expenses), log time in Timesheets, or use Add expense for fixed costs."}
        </EmptyState>
      ) : (
        <SpendingTable
          rows={rows}
          sortHeads={
            <tr className="border-b border-line text-xs font-semibold text-ink-mute">
              <SortTh label="Job / expense" sortKey="job" base={BASE} params={params} />
              <SortTh label="Date" sortKey="date" base={BASE} params={params} />
              <th className="px-4 py-3 font-semibold">Type</th>
              <SortTh label="Category" sortKey="category" base={BASE} params={params} />
              <SortTh label="Method" sortKey="method" base={BASE} params={params} />
              <SortTh label="Amount" sortKey="amount" base={BASE} params={params} align="right" />
            </tr>
          }
        />
      )}

      <ExpenseEditorHost jobs={jobs} team={team.map((m) => ({ id: m.id, name: m.name }))} today={today} />
    </div>
  );
}
