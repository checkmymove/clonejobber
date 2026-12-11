import "server-only";
import { sql } from "@/lib/db";

// Client page (Jobber client view): Billing, Recent pricing and request properties.

export interface BillingRow {
  id: string;
  kind: "invoice" | "payment" | "deposit";
  label: string;
  href: string;
  appliedTo: string;
  date: string;
  /** Pence; payments are negative, as Jobber shows them. */
  amount: number;
}

export async function getClientBilling(clientId: string): Promise<BillingRow[]> {
  const [invoices, payments] = await Promise.all([
    sql<{ id: string; number: string; issued_on: string; total: number }[]>`
      select id, number, issued_on::text, total from invoices
      where client_id = ${clientId} and status not in ('draft', 'cancelled')
    `,
    sql<{ id: string; kind: string; method: string; paid_on: string; amount: number; applied: string | null; quote_number: string | null }[]>`
      select p.id, p.kind, p.method, p.paid_on::text, p.amount,
        (select string_agg('Invoice #' || regexp_replace(i.number, '^[A-Za-z]+-', ''), ', ')
           from payment_allocations a join invoices i on i.id = a.invoice_id
          where a.payment_id = p.id) as applied,
        q.number as quote_number
      from payments p
      left join quotes q on q.id = p.quote_id
      where p.client_id = ${clientId}
    `,
  ]);
  const short = (n: string) => n.replace(/^[A-Za-z]+-/, "");
  const rows: BillingRow[] = [
    ...invoices.map((i) => ({
      id: i.id,
      kind: "invoice" as const,
      label: `Invoice #${short(i.number)}`,
      href: `/faturas/${i.id}`,
      appliedTo: "—",
      date: i.issued_on,
      amount: i.total,
    })),
    ...payments.map((p) => ({
      id: p.id,
      kind: (p.kind === "deposit" ? "deposit" : "payment") as BillingRow["kind"],
      label: p.kind === "deposit" ? "Deposit" : "Payment",
      href: `/pagamentos/${p.id}`,
      appliedTo: p.applied ?? (p.quote_number ? `Quote #${short(p.quote_number)}` : "—"),
      date: p.paid_on,
      amount: -p.amount,
    })),
  ];
  return rows.sort((a, b) => b.date.localeCompare(a.date));
}

export interface PricingRow {
  name: string;
  quoted: number | null;
  quotedOn: string | null;
  job: number | null;
  jobOn: string | null;
}

/** Jobber "Recent pricing": the last price of each line item on this client's quotes and jobs. */
export async function getRecentPricing(clientId: string): Promise<PricingRow[]> {
  return sql<PricingRow[]>`
    with q as (
      select distinct on (lower(li.name)) li.name, li.unit_price, q.created_at
      from quote_line_items li join quotes q on q.id = li.quote_id
      where q.client_id = ${clientId}
      order by lower(li.name), q.created_at desc
    ), j as (
      select distinct on (lower(li.name)) li.name, li.unit_price, j.created_at
      from job_line_items li join jobs j on j.id = li.job_id
      where j.client_id = ${clientId}
      order by lower(li.name), j.created_at desc
    )
    select coalesce(q.name, j.name) as name,
           q.unit_price as quoted, q.created_at as "quotedOn",
           j.unit_price as job, j.created_at as "jobOn"
    from q full join j on lower(q.name) = lower(j.name)
    order by greatest(q.created_at, j.created_at) desc nulls last
    limit 10
  `;
}

export interface RequestProperty {
  key: string;
  kind: "pickup" | "delivery";
  position: number;
  address: string;
  postcode: string;
  floor: string;
  hasLift: boolean;
  parking: string;
  bedrooms: number;
  requestId: string;
  requestNumber: string;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * The client's addresses that came in on their requests (collections and
 * deliveries, every stop), newest first, one per address. Addresses already
 * saved as client properties are left out so nothing shows twice.
 */
export async function getRequestProperties(
  clientId: string,
  saved: { address_line: string; postcode: string }[],
): Promise<RequestProperty[]> {
  const rows = await sql<{
    kind: "pickup" | "delivery";
    position: number;
    address: string;
    postcode: string;
    floor: string;
    has_lift: boolean;
    parking_restrictions: string;
    bedrooms: number;
    request_id: string;
    number: string;
  }[]>`
    select l.kind, l.position, l.address, l.postcode, l.floor, l.has_lift,
           l.parking_restrictions, l.bedrooms, r.id as request_id, r.number
    from request_locations l
    join requests r on r.id = l.request_id
    where r.client_id = ${clientId} and trim(l.address) <> ''
    order by r.submitted_at desc, l.kind desc, l.position
  `;
  const seen = new Set(saved.map((p) => norm(p.address_line) + "|" + norm(p.postcode)));
  const out: RequestProperty[] = [];
  for (const r of rows) {
    const key = norm(r.address) + "|" + norm(r.postcode);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      key,
      kind: r.kind,
      position: r.position,
      address: r.address.trim(),
      postcode: r.postcode.trim(),
      floor: r.floor,
      hasLift: r.has_lift,
      parking: r.parking_restrictions,
      bedrooms: r.bedrooms,
      requestId: r.request_id,
      requestNumber: r.number,
    });
  }
  return out;
}
