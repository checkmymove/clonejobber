import "server-only";
import { sql } from "@/lib/db";
import { toDateInput } from "@/lib/format";
import { isMissingExpensesTable } from "@/lib/expenses/queries";
import type { ExpenseType } from "@/lib/expenses/constants";
import { entryPrice, entrySeconds } from "@/lib/team/time";
import { isMissingFinanceSchema } from "./accounts";

/**
 * One line of Finance › Expenses. An expense record (fixed or other), or the labour of one job
 * on one day: the finished time entries logged on it, at each person's rate (Timesheets).
 */
export type SpendingRow = {
  /** Expense id, or "labour:<job id | none>:<day>". */
  id: string;
  type: ExpenseType;
  date: string;
  category: string;
  description: string;
  vendor: string;
  /** Expense method; null for labour. */
  method: string | null;
  /** Pence. */
  amount: number;
  job_id: string | null;
  job_number: string | null;
  client_id: string | null;
  client_name: string | null;
  /** Labour only. */
  labour: { seconds: number; entries: number; people: string[] } | null;
  /** Expense paid by a team member, reimbursed with payroll. */
  member_id: string | null;
};

type ExpenseDbRow = {
  id: string;
  spent_on: string | Date;
  category: string;
  description: string;
  vendor: string;
  amount: number;
  payment_method: string;
  fixed: boolean;
  member_id: string | null;
  job_id: string | null;
  job_number: string | null;
  client_id: string | null;
  client_name: string | null;
};

type LabourDbRow = {
  job_id: string | null;
  job_number: string | null;
  client_id: string | null;
  client_name: string | null;
  member_name: string;
  day: string | Date;
  started_at: string;
  ended_at: string;
  hourly_rate: number;
};

/**
 * Everything spent between two London days (both included; null = all time): expense
 * records and labour. A running clock is left out until it stops: what it pays is not known yet.
 * Null until the expenses table exists.
 */
export async function listSpending(companyId: string, bounds: [string, string] | null): Promise<SpendingRow[] | null> {
  const from = bounds?.[0] ?? null;
  const to = bounds?.[1] ?? null;
  let expenses: ExpenseDbRow[];
  try {
    expenses = await sql<ExpenseDbRow[]>`
      select e.id, e.spent_on, e.category, e.description, e.vendor, e.amount, e.payment_method, e.fixed, e.member_id,
             e.job_id, j.number as job_number, c.id as client_id,
             nullif(trim(coalesce(c.first_name, '') || ' ' || coalesce(c.last_name, '')), '') as client_name
      from expenses e
      left join jobs j on j.id = e.job_id
      left join clients c on c.id = j.client_id
      where e.company_id = ${companyId}
        and (${from}::date is null or e.spent_on >= ${from}::date)
        and (${to}::date is null or e.spent_on <= ${to}::date)
    `;
  } catch (error) {
    if (isMissingExpensesTable(error) || isMissingFinanceSchema(error)) return null;
    throw error;
  }

  const labour = await sql<LabourDbRow[]>`
    select t.job_id, j.number as job_number, c.id as client_id,
           nullif(trim(coalesce(c.first_name, '') || ' ' || coalesce(c.last_name, '')), '') as client_name,
           m.name as member_name,
           (t.started_at at time zone 'Europe/London')::date as day, t.started_at, t.ended_at,
           coalesce(t.hourly_rate, m.hourly_rate)::float as hourly_rate
    from time_entries t
    join team_members m on m.id = t.member_id
    left join jobs j on j.id = t.job_id
    left join clients c on c.id = j.client_id
    where t.company_id = ${companyId} and t.ended_at is not null
      and (${from}::date is null or (t.started_at at time zone 'Europe/London')::date >= ${from}::date)
      and (${to}::date is null or (t.started_at at time zone 'Europe/London')::date <= ${to}::date)
    order by t.started_at
  `;

  const rows: SpendingRow[] = expenses.map((e) => ({
    id: e.id,
    type: e.fixed ? "fixed" : "others",
    date: toDateInput(e.spent_on),
    category: e.category,
    description: e.description,
    vendor: e.vendor,
    method: e.payment_method,
    amount: e.amount,
    job_id: e.job_id,
    job_number: e.job_number,
    client_id: e.client_id,
    client_name: e.client_name,
    labour: null,
    member_id: e.member_id,
  }));

  const now = new Date();
  const groups = new Map<string, SpendingRow>();
  for (const t of labour) {
    const day = toDateInput(t.day);
    const key = `labour:${t.job_id ?? "none"}:${day}`;
    const seconds = entrySeconds(t.started_at, t.ended_at, now);
    const row =
      groups.get(key) ??
      ({
        id: key,
        type: "labour",
        date: day,
        category: "labour",
        description: "",
        vendor: "",
        method: null,
        amount: 0,
        job_id: t.job_id,
        job_number: t.job_number,
        client_id: t.client_id,
        client_name: t.client_name,
        labour: { seconds: 0, entries: 0, people: [] },
        member_id: null,
      } satisfies SpendingRow);
    // Same rounding as Timesheets and the job's Labour card: each entry to the penny.
    row.amount += entryPrice(seconds, t.hourly_rate);
    row.labour!.seconds += seconds;
    row.labour!.entries += 1;
    if (!row.labour!.people.includes(t.member_name)) row.labour!.people.push(t.member_name);
    groups.set(key, row);
  }
  rows.push(...groups.values());
  return rows.sort((a, b) => b.date.localeCompare(a.date) || b.amount - a.amount);
}

export type SpendingTotals = Record<ExpenseType | "total", { amount: number; count: number; previous: number }>;

/** Box totals: rows of the period and of the period before it, split by type. */
export function spendingTotals(rows: SpendingRow[], bounds: [string, string], previous: [string, string]): SpendingTotals {
  const blank = () => ({ amount: 0, count: 0, previous: 0 });
  const totals: SpendingTotals = { total: blank(), fixed: blank(), labour: blank(), others: blank() };
  for (const r of rows) {
    if (r.date >= bounds[0] && r.date <= bounds[1]) {
      for (const t of [totals.total, totals[r.type]]) {
        t.amount += r.amount;
        t.count += 1;
      }
    } else if (r.date >= previous[0] && r.date <= previous[1]) {
      totals.total.previous += r.amount;
      totals[r.type].previous += r.amount;
    }
  }
  return totals;
}

/** Jobs an expense can be booked against (Add expense dialog). */
export async function listJobsForSpending(companyId: string): Promise<{ id: string; label: string }[]> {
  const rows = await sql<{ id: string; number: string; client: string; title: string }[]>`
    select j.id, j.number, trim(c.first_name || ' ' || c.last_name) as client, coalesce(j.title, '') as title
    from jobs j
    join clients c on c.id = j.client_id
    where j.company_id = ${companyId} and j.status <> 'cancelled'
    order by j.created_at desc
    limit 300
  `;
  return rows.map((r) => ({ id: r.id, label: `${r.number} · ${r.client}${r.title ? ` · ${r.title}` : ""}` }));
}
