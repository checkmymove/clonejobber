import "server-only";
import { sql } from "@/lib/db";

// Client page (Jobber client view): Billing, Client schedule and Recent pricing.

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

export type ScheduleKind = "assessment" | "task" | "event" | "visit" | "reminder";

export interface ScheduleRow {
  id: string;
  kind: ScheduleKind;
  /** Where the row lives: an appointment can be completed from here. */
  source: "appointment" | "visit" | "task" | "reminder";
  /** Document the item belongs to (what the filter buttons use); null for a loose task or appointment. */
  doc: "request" | "quote" | "job" | "invoice" | null;
  date: string;
  time: string;
  status: "scheduled" | "done" | "cancelled" | "overdue";
  title: string;
  subtitle: string;
  assigned: string[];
  href: string | null;
}

export async function getClientSchedule(clientId: string): Promise<ScheduleRow[]> {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
  const [appts, visits, tasks, reminders] = await Promise.all([
    sql<{ id: string; title: string; kind: string; starts_at: Date; notes: string; status: string; request_id: string | null }[]>`
      select id, title, kind, starts_at, notes, status, request_id from appointments
      where client_id = ${clientId}
    `,
    sql<{
      id: string;
      job_id: string;
      number: string;
      job_title: string;
      title: string;
      visit_date: string | null;
      start_time: string;
      instructions: string;
      delivery_address: string;
      status: string;
      members: string[] | null;
      assignee: string;
    }[]>`
      select v.id, j.id as job_id, j.number, j.title as job_title, v.title, v.visit_date::text,
             v.start_time, v.instructions, j.delivery_address, v.status, v.assignee,
             (select array_agg(t.name order by t.sort, t.name)
                from job_visit_members m join team_members t on t.id = m.member_id
               where m.visit_id = v.id) as members
      from job_visits v join jobs j on j.id = v.job_id
      where j.client_id = ${clientId}
    `,
    sql<{ id: string; title: string; notes: string; task_date: string | null; start_time: string; status: string; assignee: string }[]>`
      select id, title, notes, task_date::text, start_time, status, assignee from schedule_tasks
      where client_id = ${clientId}
    `,
    sql<{ id: string; kind: string; title: string; reminder_date: string; status: string; quote_id: string | null; invoice_id: string | null }[]>`
      select r.id, r.kind, r.title, r.reminder_date::text, r.status, r.quote_id, r.invoice_id
      from schedule_reminders r
      left join quotes q on q.id = r.quote_id
      left join invoices i on i.id = r.invoice_id
      where coalesce(q.client_id, i.client_id) = ${clientId}
    `,
  ]);

  const overdue = (status: string, date: string | null) =>
    status === "scheduled" && date && date < today ? "overdue" : (status as ScheduleRow["status"]);
  const london = (d: Date) => ({
    date: new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(d),
    time: new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d),
  });
  const short = (n: string) => n.replace(/^[A-Za-z]+-/, "");

  const rows: ScheduleRow[] = [
    ...appts.map((a) => {
      const t = london(a.starts_at);
      return {
        id: a.id,
        kind: (a.kind === "assessment" ? "assessment" : "event") as ScheduleKind,
        source: "appointment" as const,
        doc: a.request_id ? ("request" as const) : null,
        date: t.date,
        time: t.time,
        status: overdue(a.status, t.date),
        title: a.title,
        subtitle: a.notes,
        assigned: [],
        href: a.request_id ? `/solicitacoes/${a.request_id}` : null,
      };
    }),
    ...visits.map((v) => ({
      id: v.id,
      kind: "visit" as const,
      source: "visit" as const,
      doc: "job" as const,
      date: v.visit_date ?? "",
      time: v.start_time,
      status: overdue(v.status, v.visit_date),
      title: `Visit for Job #${short(v.number)}${v.title || v.job_title ? ` - ${v.title || v.job_title}` : ""}`,
      subtitle: v.instructions || (v.delivery_address ? `Delivery Address: ${v.delivery_address}` : ""),
      assigned: v.members?.length ? v.members : v.assignee ? [v.assignee] : [],
      href: `/servicos/${v.job_id}`,
    })),
    ...tasks.map((t) => ({
      id: t.id,
      kind: "task" as const,
      source: "task" as const,
      doc: null,
      date: t.task_date ?? "",
      time: t.start_time,
      status: overdue(t.status, t.task_date),
      title: t.title,
      subtitle: t.notes,
      assigned: t.assignee ? [t.assignee] : [],
      href: null,
    })),
    ...reminders.map((r) => ({
      id: r.id,
      kind: "reminder" as const,
      source: "reminder" as const,
      doc: r.invoice_id ? ("invoice" as const) : ("quote" as const),
      date: r.reminder_date,
      time: "",
      status: overdue(r.status, r.reminder_date),
      title: r.title,
      subtitle: r.kind === "invoice" ? "Invoice reminder" : "Quote reminder",
      assigned: [],
      href: r.invoice_id ? `/faturas/${r.invoice_id}` : r.quote_id ? `/cotacoes/${r.quote_id}` : null,
    })),
  ];
  return rows.sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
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
  /** Day of the move asked for on the request; null when the client left it open. */
  moveDate: string | null;
  requestedOn: string;
}

export interface PropertyDates {
  moveDate: string | null;
  requestedOn: string;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const addressKey = (address: string, postcode: string) => norm(address) + "|" + norm(postcode);

/**
 * The client's addresses that came in on their requests (collections and
 * deliveries, every stop), newest first, one per address. Addresses already
 * saved as client properties are left out so nothing shows twice; `savedDates`
 * gives those (by property id) the dates of the latest request that used them.
 */
export async function getRequestProperties(
  clientId: string,
  saved: { id: string; address_line: string; postcode: string }[],
): Promise<{ unsaved: RequestProperty[]; savedDates: Record<string, PropertyDates> }> {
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
    move_date: string | null;
    submitted_at: string;
  }[]>`
    select l.kind, l.position, l.address, l.postcode, l.floor, l.has_lift,
           l.parking_restrictions, l.bedrooms, r.id as request_id, r.number,
           r.move_date::text, r.submitted_at
    from request_locations l
    join requests r on r.id = l.request_id
    where r.client_id = ${clientId} and trim(l.address) <> ''
    order by r.submitted_at desc, l.kind desc, l.position
  `;
  const savedKeys = new Map(saved.map((p) => [p.id, addressKey(p.address_line, p.postcode)]));
  const savedDates: Record<string, PropertyDates> = {};
  for (const [propertyId, key] of savedKeys) {
    const r = rows.find((x) => addressKey(x.address, x.postcode) === key);
    if (r) savedDates[propertyId] = { moveDate: r.move_date, requestedOn: r.submitted_at };
  }
  const seen = new Set(savedKeys.values());
  const unsaved: RequestProperty[] = [];
  for (const r of rows) {
    const key = addressKey(r.address, r.postcode);
    if (seen.has(key)) continue;
    seen.add(key);
    unsaved.push({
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
      moveDate: r.move_date,
      requestedOn: r.submitted_at,
    });
  }
  return { unsaved, savedDates };
}
