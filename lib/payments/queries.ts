import "server-only";
import { sql } from "@/lib/db";
import { freeDepositsForInvoice } from "./engine";
import { toDateInput, todayLondonInput } from "@/lib/format";
import { rangeBounds as financeRangeBounds } from "@/lib/finance/ranges";

export interface PaymentRow {
  id: string;
  kind: string;
  method: string;
  status: string;
  amount: number;
  paid_on: string;
  reference: string;
  account_id: string | null;
  /** Null when the payment names no account. */
  account: { name: string; provider: string } | null;
  client_id: string;
  client_name: string;
  quote_id: string | null;
  quote_number: string | null;
  invoices: { id: string; number: string }[];
}

export interface PaymentDetail extends PaymentRow {
  details: string;
  receipt_sent_at: string | null;
  created_at: string;
  client_email: string;
  client_phone: string;
  client_address: string;
  allocations: {
    invoice_id: string;
    number: string;
    amount: number;
    total: number;
    balance: number;
    status: string;
  }[];
}

export type PaymentFilters = {
  q?: string;
  method?: string;
  kind?: string;
  /** "30d" | "month" | "last_month" | "year" | "" */
  range?: string;
};

export function rangeBounds(range: string | undefined, today = todayLondonInput()): [string, string] | null {
  return financeRangeBounds(range, today);
}

/**
 * Method filter value: a method ("bank_transfer"), one account ("account:<id>") or the
 * payments of an account method that name no account ("none:bank_transfer").
 */
function methodFilter(raw: string | undefined): { method: string; accountId: string; none: boolean } {
  const value = raw ?? "";
  if (value.startsWith("account:")) {
    const id = value.slice(8);
    return { method: "", accountId: /^[0-9a-f-]{36}$/i.test(id) ? id : "00000000-0000-0000-0000-000000000000", none: false };
  }
  if (value.startsWith("none:")) return { method: value.slice(5), accountId: "", none: true };
  return { method: value, accountId: "", none: false };
}

export async function listPayments(companyId: string, f: PaymentFilters = {}): Promise<PaymentRow[]> {
  const q = (f.q ?? "").trim();
  const like = `%${q}%`;
  const bounds = rangeBounds(f.range);
  const m = methodFilter(f.method);
  const rows = await sql<PaymentRow[]>`
    select p.id, p.kind, p.method, p.status, p.amount, p.paid_on, p.reference,
           p.account_id,
           case when pa.id is null then null
                else json_build_object('name', pa.name, 'provider', pa.provider) end as account,
           p.client_id, trim(c.first_name || ' ' || c.last_name) as client_name,
           p.quote_id, q.number as quote_number,
           coalesce((
             select json_agg(json_build_object('id', i.id, 'number', i.number) order by i.number)
             from payment_allocations a join invoices i on i.id = a.invoice_id
             where a.payment_id = p.id
           ), '[]'::json) as invoices
    from payments p
    join clients c on c.id = p.client_id
    left join quotes q on q.id = p.quote_id
    left join payment_accounts pa on pa.id = p.account_id
    where p.company_id = ${companyId}
      and (${m.method} = '' or p.method = ${m.method})
      and (${m.accountId} = '' or p.account_id = ${m.accountId || null}::uuid)
      and (not ${m.none} or p.account_id is null)
      and (${f.kind ?? ""} = '' or p.kind = ${f.kind ?? ""})
      and (${bounds === null} or p.paid_on between ${bounds?.[0] ?? null}::date and ${bounds?.[1] ?? null}::date)
      and (${q === ""}
        or c.first_name ilike ${like}
        or c.last_name ilike ${like}
        or p.reference ilike ${like}
        or p.details ilike ${like}
        or pa.name ilike ${like}
        or q.number ilike ${like}
        or exists (select 1 from payment_allocations a join invoices i on i.id = a.invoice_id
                   where a.payment_id = p.id and i.number ilike ${like}))
    order by p.paid_on desc, p.created_at desc
  `;
  return rows.map((r) => ({ ...r, paid_on: toDateInput(r.paid_on) }));
}

export async function getPaymentDetail(id: string): Promise<PaymentDetail | null> {
  const rows = await sql<PaymentDetail[]>`
    select p.id, p.kind, p.method, p.status, p.amount, p.paid_on, p.reference, p.details,
           p.receipt_sent_at, p.created_at,
           p.account_id,
           case when pa.id is null then null
                else json_build_object('name', pa.name, 'provider', pa.provider) end as account,
           p.client_id, trim(c.first_name || ' ' || c.last_name) as client_name,
           c.email as client_email, c.phone as client_phone,
           p.quote_id, q.number as quote_number,
           '[]'::json as invoices
    from payments p
    join clients c on c.id = p.client_id
    left join quotes q on q.id = p.quote_id
    left join payment_accounts pa on pa.id = p.account_id
    where p.id = ${id}
    limit 1
  `;
  const row = rows[0];
  if (!row) return null;
  const [allocations, address] = await Promise.all([
    sql<PaymentDetail["allocations"]>`
      select a.invoice_id, i.number, a.amount, i.total, i.balance, i.status
      from payment_allocations a join invoices i on i.id = a.invoice_id
      where a.payment_id = ${id}
      order by i.number
    `,
    sql<{ line: string }[]>`
      select concat_ws(', ', nullif(address_line, ''), nullif(city, ''), nullif(postcode, '')) as line
      from client_addresses where client_id = ${row.client_id}
      order by is_billing desc, is_primary desc, created_at
      limit 1
    `,
  ]);
  return {
    ...row,
    paid_on: toDateInput(row.paid_on),
    client_address: address[0]?.line ?? "",
    allocations,
    invoices: allocations.map((a) => ({ id: a.invoice_id, number: a.number })),
  };
}

export interface OutstandingInvoice {
  id: string;
  number: string;
  status: string;
  due_on: string;
  total: number;
  balance: number;
  subject: string;
}

/** Invoices that can take a payment: draft, sent or past due with a balance. */
export async function listOutstandingInvoices(clientId: string): Promise<OutstandingInvoice[]> {
  const rows = await sql<OutstandingInvoice[]>`
    select id, number, status, due_on, total, balance, subject
    from invoices
    where client_id = ${clientId}
      and status in ('draft', 'sent', 'overdue')
      and balance > 0
    order by due_on, number
  `;
  return rows.map((r) => ({ ...r, due_on: toDateInput(r.due_on) }));
}

export interface DepositQuote {
  id: string;
  number: string;
  title: string;
  total: number;
  required: number;
  collected: number;
}

/** Quotes that can take a deposit (not declined or expired). */
export async function listDepositQuotes(clientId: string): Promise<DepositQuote[]> {
  return sql<DepositQuote[]>`
    select q.id, q.number, q.title, q.total, q.deposit as required,
           coalesce((select sum(p.amount) from payments p
                     where p.quote_id = q.id and p.kind = 'deposit'), 0)::int as collected
    from quotes q
    where q.client_id = ${clientId}
      and q.status not in ('rejected', 'expired')
      and q.archived_at is null
    order by q.created_at desc
  `;
}

export interface QuoteDepositSummary {
  required: number;
  collected: number;
  deposits: { id: string; amount: number; paid_on: string; method: string }[];
}

export async function getQuoteDeposits(quoteId: string): Promise<QuoteDepositSummary> {
  const [quote, deposits] = await Promise.all([
    sql<{ deposit: number }[]>`select deposit from quotes where id = ${quoteId}`,
    sql<QuoteDepositSummary["deposits"]>`
      select id, amount, paid_on, method from payments
      where quote_id = ${quoteId} and kind = 'deposit'
      order by paid_on, created_at
    `,
  ]);
  return {
    required: quote[0]?.deposit ?? 0,
    collected: deposits.reduce((s, d) => s + d.amount, 0),
    deposits: deposits.map((d) => ({ ...d, paid_on: toDateInput(d.paid_on) })),
  };
}

/**
 * Deposit money not yet on any invoice that a new invoice (for this quote, or with no quote)
 * takes off its balance when saved: the same rule as applyDepositsToInvoice.
 */
export async function getFreeDeposit(clientId: string, quoteId: string | null): Promise<number> {
  const deposits = await freeDepositsForInvoice(sql, { clientId, quoteId });
  return deposits.reduce((sum, d) => sum + d.free, 0);
}

export interface InvoicePaymentLine {
  payment_id: string;
  kind: string;
  method: string;
  amount: number;
  paid_on: string;
}

export async function listInvoicePayments(invoiceId: string): Promise<InvoicePaymentLine[]> {
  const rows = await sql<InvoicePaymentLine[]>`
    select p.id as payment_id, p.kind, p.method, a.amount, p.paid_on
    from payment_allocations a join payments p on p.id = a.payment_id
    where a.invoice_id = ${invoiceId}
    order by p.paid_on, p.created_at
  `;
  return rows.map((r) => ({ ...r, paid_on: toDateInput(r.paid_on) }));
}

export interface PaymentMetrics {
  collected30: number;
  collectedPrev30: number;
  count30: number;
  avgDaysToPaid: number | null;
  avgDaysToPaidPrev: number | null;
  paidOnTimeRate: number | null;
  paidOnTimeRatePrev: number | null;
}

export async function getPaymentMetrics(companyId: string): Promise<PaymentMetrics> {
  const rows = await sql<
    {
      collected30: number;
      collected_prev30: number;
      count30: number;
      avg_days: number | null;
      avg_days_prev: number | null;
      on_time: number | null;
      on_time_prev: number | null;
    }[]
  >`
    with today as (select (timezone('Europe/London', now()))::date as d)
    select
      coalesce(sum(p.amount) filter (where p.paid_on > t.d - 30), 0)::int as collected30,
      coalesce(sum(p.amount) filter (where p.paid_on <= t.d - 30 and p.paid_on > t.d - 60), 0)::int
        as collected_prev30,
      (count(*) filter (where p.paid_on > t.d - 30))::int as count30,
      (select avg((timezone('Europe/London', i.paid_at))::date - i.issued_on)::float
         from invoices i where i.company_id = ${companyId} and i.status = 'paid'
           and i.closed_at is null and i.paid_at is not null
           and (timezone('Europe/London', i.paid_at))::date > t.d - 30) as avg_days,
      (select avg((timezone('Europe/London', i.paid_at))::date - i.issued_on)::float
         from invoices i where i.company_id = ${companyId} and i.status = 'paid'
           and i.closed_at is null and i.paid_at is not null
           and (timezone('Europe/London', i.paid_at))::date <= t.d - 30
           and (timezone('Europe/London', i.paid_at))::date > t.d - 60) as avg_days_prev,
      (select avg(case when (timezone('Europe/London', i.paid_at))::date <= i.due_on then 1.0 else 0.0 end)::float
         from invoices i where i.company_id = ${companyId} and i.status = 'paid'
           and i.closed_at is null and i.paid_at is not null
           and (timezone('Europe/London', i.paid_at))::date > t.d - 60) as on_time,
      (select avg(case when (timezone('Europe/London', i.paid_at))::date <= i.due_on then 1.0 else 0.0 end)::float
         from invoices i where i.company_id = ${companyId} and i.status = 'paid'
           and i.closed_at is null and i.paid_at is not null
           and (timezone('Europe/London', i.paid_at))::date <= t.d - 60
           and (timezone('Europe/London', i.paid_at))::date > t.d - 120) as on_time_prev
    from today t
    left join payments p on p.company_id = ${companyId}
    group by t.d
  `;
  const r = rows[0];
  return {
    collected30: r?.collected30 ?? 0,
    collectedPrev30: r?.collected_prev30 ?? 0,
    count30: r?.count30 ?? 0,
    avgDaysToPaid: r?.avg_days ?? null,
    avgDaysToPaidPrev: r?.avg_days_prev ?? null,
    paidOnTimeRate: r?.on_time ?? null,
    paidOnTimeRatePrev: r?.on_time_prev ?? null,
  };
}

/**
 * Collection address of the move being paid: the request behind the invoice or quote,
 * then the job's own address, then the client's latest request. Empty when there is none.
 */
export async function getCollectionAddress(
  clientId: string,
  from: { invoiceId: string | null; quoteId: string | null },
): Promise<string> {
  const rows = await sql<{ address: string; postcode: string }[]>`
    with doc as (
      select coalesce(j.request_id, q.request_id, jq.request_id) as request_id, j.pickup_address, 0 as rank
      from invoices i
      left join jobs j on j.id = i.job_id
      left join quotes q on q.id = i.quote_id
      left join quotes jq on jq.id = j.quote_id
      where i.id = ${from.invoiceId}::uuid and i.client_id = ${clientId}
      union all
      select q.request_id, null, 1
      from quotes q where q.id = ${from.quoteId}::uuid and q.client_id = ${clientId}
    ), found as (
      select l.address, l.postcode, d.rank * 2 as rank, null::timestamptz as at
      from doc d
      join request_locations l on l.request_id = d.request_id and l.kind = 'pickup' and l.position = 0
      union all
      select d.pickup_address, '', d.rank * 2 + 1, null from doc d
      union all
      select l.address, l.postcode, 10, r.submitted_at
      from requests r
      join request_locations l on l.request_id = r.id and l.kind = 'pickup' and l.position = 0
      where r.client_id = ${clientId}
    )
    select address, postcode from found
    where coalesce(address, '') <> ''
    order by rank, at desc nulls last
    limit 1
  `;
  const row = rows[0];
  if (!row) return "";
  const squash = (s: string) => s.replace(/\s/g, "").toLowerCase();
  return row.postcode && !squash(row.address).includes(squash(row.postcode))
    ? `${row.address}, ${row.postcode}`
    : row.address;
}

export interface AccountTotal {
  /** Null for the payments of this method that name no account. */
  account_id: string | null;
  method: string;
  name: string;
  provider: string;
  active: boolean;
  amount: number;
  count: number;
  /** Same account, the period of the same length just before. */
  previous: number;
}

/**
 * Money in per account of a method between two days (both included): every active account,
 * archived ones that took money in the period, and a "no account" line when some payments
 * name none. Deposits count: they are money received.
 */
export async function getAccountTotals(
  companyId: string,
  method: "bank_transfer" | "card",
  bounds: [string, string],
  previous: [string, string],
): Promise<AccountTotal[]> {
  const rows = await sql<AccountTotal[]>`
    with sums as (
      select p.account_id,
             coalesce(sum(p.amount) filter (where p.paid_on between ${bounds[0]}::date and ${bounds[1]}::date), 0)::int as amount,
             (count(*) filter (where p.paid_on between ${bounds[0]}::date and ${bounds[1]}::date))::int as count,
             coalesce(sum(p.amount) filter (where p.paid_on between ${previous[0]}::date and ${previous[1]}::date), 0)::int as previous
      from payments p
      where p.company_id = ${companyId} and p.method = ${method}
        and p.paid_on between ${previous[0]}::date and ${bounds[1]}::date
      group by p.account_id
    )
    select a.id as account_id, a.method, a.name, a.provider, a.active, a.sort,
           coalesce(s.amount, 0) as amount, coalesce(s.count, 0) as count, coalesce(s.previous, 0) as previous
    from payment_accounts a
    left join sums s on s.account_id = a.id
    where a.company_id = ${companyId} and a.method = ${method}
      and (a.active or coalesce(s.count, 0) > 0)
    union all
    select null, ${method}, '', '', true, 2147483647, s.amount, s.count, s.previous
    from sums s
    where s.account_id is null and s.count > 0
    order by active desc, sort, name
  `;
  return rows;
}
