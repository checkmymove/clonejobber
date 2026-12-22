import "server-only";
import { sql } from "@/lib/db";
import type { Member } from "@/lib/auth/member";
import { getDashboard } from "@/lib/funnel/dashboard";
import { listClients } from "@/lib/clients/queries";
import { getInvoiceDetail, listInvoices } from "@/lib/invoices/queries";
import { isUuid } from "@/lib/funnel/validation";
import { INVOICE_STATUS_META } from "@/lib/invoices/status";
import { listJobs } from "@/lib/jobs/queries";
import { JOB_STATUS_META } from "@/lib/jobs/status";
import { listQuotes } from "@/lib/quotes/queries";
import { quoteListStatus } from "@/lib/quotes/metrics";
import { REQUEST_STATUS_META, requestListStatus } from "@/lib/requests/metrics";
import { listRequests } from "@/lib/requests/queries";
import { categoryLabel } from "@/lib/expenses/constants";
import { paymentMethodLabel } from "@/lib/payments/constants";
import { listPayments } from "@/lib/payments/queries";
import { toDateInput } from "@/lib/format";
import { addDays } from "@/lib/schedule/dates";

/** What only managers see in the app. Callers use requireManager or check the role first. */

export async function getOfficeSummary(member: Member) {
  const d = await getDashboard(member.companySlug);
  const { from, to } = d.upcomingWeek;
  const [visits] = await sql<{ now: number; before: number; value_before: number }[]>`
    with v as (
      select v.visit_date as day, j.id, j.total
      from job_visits v join jobs j on j.id = v.job_id
      where j.company_id = ${member.companyId} and j.status <> 'cancelled' and v.status <> 'cancelled' and not v.later
        and v.visit_date between ${addDays(from, -7)}::date and ${to}::date
    )
    select (count(*) filter (where day >= ${from}::date))::int as now,
           (count(*) filter (where day < ${from}::date))::int as before,
           coalesce((select sum(total) from (select distinct id, total from v where day < ${from}::date) p), 0)::int as value_before
    from v
  `;
  const change = (now: number, before: number) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);
  const none = { n: 0, total: 0 };
  return {
    todo: [
      { key: "quotes", label: "Quotes with changes requested", ...(d.quotes.changes ?? none) },
      { key: "jobs", label: "Jobs that need action", ...(d.jobs.action_required ?? none) },
      { key: "awaiting", label: "Invoices awaiting payment", ...(d.invoices.awaiting_payment ?? none) },
      { key: "past_due", label: "Invoices past due", ...(d.invoices.past_due ?? none) },
    ],
    week: { from, to },
    jobValue: { value: d.upcomingJobs, change: change(d.upcomingJobs, visits.value_before) },
    visits: { value: visits.now, change: change(visits.now, visits.before) },
  };
}

export const SEARCH_KINDS = [
  { key: "clients", label: "Clients" },
  { key: "requests", label: "Requests" },
  { key: "quotes", label: "Quotes" },
  { key: "jobs", label: "Jobs" },
  { key: "invoices", label: "Invoices" },
  { key: "payments", label: "Payments" },
  { key: "expenses", label: "Expenses" },
] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number]["key"];

export type SearchHit = {
  id: string;
  kind: SearchKind;
  title: string;
  detail: string;
  status: string;
  statusKey: string;
  amount: number | null;
  at: string;
  phone: string;
  /** Opens inside the app; null when the app has no screen for it. */
  href: string | null;
  /** Desktop page, for the owner only. */
  desktopHref: string | null;
};

export const SEARCH_PAGE = 30;

/**
 * What matches the text, newest first. With one kind chosen it also counts its statuses,
 * so the list can be narrowed to one of them as on the desktop.
 */
export async function searchApp(
  member: Member,
  q: string,
  kind: SearchKind | null,
  status: string | null = null,
  limit = SEARCH_PAGE,
): Promise<{ hits: SearchHit[]; total: number; all: number; statuses: { key: string; label: string; n: number }[] }> {
  const wants = (k: SearchKind) => kind === null || kind === k;
  const slug = member.companySlug;
  const when = (value: string | Date) => new Date(value).toISOString();
  const [clients, requests, quotes, jobs, invoices, payments, expenses] = await Promise.all([
    wants("clients") ? listClients(slug, q) : [],
    wants("requests") ? listRequests(slug, q) : [],
    wants("quotes") ? listQuotes(slug, q) : [],
    wants("jobs") ? listJobs(slug, q) : [],
    wants("invoices") ? listInvoices(slug, q) : [],
    wants("payments") ? listPayments(member.companyId, { q }) : [],
    wants("expenses")
      ? sql<{ id: string; category: string; description: string; vendor: string; amount: number; created_at: string; spent_on: string }[]>`
          select id, category, description, vendor, amount, created_at, spent_on from expenses
          where company_id = ${member.companyId}
            and (${q === ""} or description ilike ${`%${q}%`} or vendor ilike ${`%${q}%`} or category ilike ${`%${q}%`})
          order by created_at desc
        `
      : [],
  ]);
  const desk = (path: string) => (member.desktop ? path : null);

  const hits: SearchHit[] = [
    ...clients.map((c) => ({
      id: c.id, kind: "clients" as const, title: `${c.first_name} ${c.last_name}`.trim() || c.company_name || c.email,
      detail: [c.company_name, c.phone].filter(Boolean).join(" · "), status: "", statusKey: "", amount: null, at: when(c.created_at),
      phone: c.phone ?? "", href: `/app/clients/${c.id}`, desktopHref: null,
    })),
    ...requests.map((r) => ({
      id: r.id, kind: "requests" as const, title: r.client_name,
      detail: [r.number, r.pickup_address].filter(Boolean).join(" · "),
      status: REQUEST_STATUS_META[requestListStatus(r)].label, statusKey: requestListStatus(r), amount: null,
      at: when(r.submitted_at), phone: r.client_phone ?? "", href: `/app/records/request/${r.id}`, desktopHref: null,
    })),
    ...quotes.map((x) => {
      const state = quoteListStatus(x.status, x.converted_at, x.archived_at);
      return {
      id: x.id, kind: "quotes" as const, title: x.client_name, detail: [x.number, x.title].filter(Boolean).join(" · "),
      status: state.label, statusKey: state.key, amount: x.total, at: when(x.created_at),
      phone: "", href: `/app/records/quote/${x.id}`, desktopHref: null,
      };
    }),
    ...jobs.map((j) => ({
      id: j.id, kind: "jobs" as const, title: j.client_name, detail: [j.number, j.title].filter(Boolean).join(" · "),
      status: JOB_STATUS_META[j.list_status].label, statusKey: j.list_status, amount: j.total, at: when(j.created_at), phone: "",
      href: `/app/jobs/${j.id}`, desktopHref: null,
    })),
    ...invoices.map((i) => ({
      id: i.id, kind: "invoices" as const, title: i.client_name, detail: [i.number, i.subject].filter(Boolean).join(" · "),
      status: INVOICE_STATUS_META[i.list_status].label, statusKey: i.list_status, amount: i.total, at: when(i.created_at), phone: "",
      href: `/app/invoices/${i.id}`, desktopHref: null,
    })),
    ...payments.map((p) => ({
      id: p.id, kind: "payments" as const, title: p.client_name,
      detail: [paymentMethodLabel(p.method), p.invoices.map((i) => i.number).join(", ") || p.quote_number].filter(Boolean).join(" · "),
      status: p.kind === "deposit" ? "Deposit" : "", statusKey: p.kind, amount: p.amount,
      at: `${p.paid_on}T12:00:00.000Z`, phone: "", href: `/app/payments/${p.id}`, desktopHref: null,
    })),
    ...expenses.map((e) => ({
      id: e.id, kind: "expenses" as const, title: e.description || e.vendor || categoryLabel(e.category),
      detail: [categoryLabel(e.category), e.vendor].filter(Boolean).join(" · "), status: "", statusKey: "", amount: e.amount,
      at: `${toDateInput(e.spent_on)}T12:00:00.000Z`, phone: "", href: null, desktopHref: desk("/despesas"),
    })),
  ];
  const statuses = new Map<string, { key: string; label: string; n: number }>();
  if (kind && kind !== "payments") {
    for (const h of hits) {
      if (h.statusKey) statuses.set(h.statusKey, { key: h.statusKey, label: h.status, n: (statuses.get(h.statusKey)?.n ?? 0) + 1 });
    }
  }
  const found = status && statuses.size ? hits.filter((h) => h.statusKey === status) : hits;
  return {
    hits: found.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit),
    total: found.length,
    all: hits.length,
    statuses: [...statuses.values()].sort((a, b) => b.n - a.n),
  };
}

/** Open jobs, as the target of a time entry. */
export async function listOpenJobs(member: Member): Promise<{ id: string; label: string }[]> {
  return sql<{ id: string; label: string }[]>`
    select j.id, j.number || ' · ' || trim(c.first_name || ' ' || c.last_name) as label
    from jobs j join clients c on c.id = j.client_id
    where j.company_id = ${member.companyId} and j.status not in ('done', 'cancelled')
    order by j.scheduled_date desc nulls last limit 200
  `;
}

/** The invoice, when it belongs to the manager's company. */
export async function getAppInvoice(member: Member, id: string) {
  if (!isUuid(id)) return null;
  const [own] = await sql`select 1 from invoices where id = ${id} and company_id = ${member.companyId}`;
  return own ? getInvoiceDetail(id) : null;
}

export type ClientWork = { key: string; label: string; at: string; amount: number | null; href: string | null };

/** Everything done for a client, newest first. Null when the client is not the company's. */
export async function getClientWork(member: Member, clientId: string): Promise<ClientWork[] | null> {
  if (!isUuid(clientId)) return null;
  const [own] = await sql`select 1 from clients where id = ${clientId} and company_id = ${member.companyId}`;
  if (!own) return null;
  const rows = await sql<{ kind: string; id: string; number: string; amount: number | null; at: Date }[]>`
    select 'request' as kind, id, number, null::int as amount, submitted_at as at
      from requests where client_id = ${clientId}
    union all select 'quote', id, number, total, created_at from quotes where client_id = ${clientId}
    union all select 'job', id, number, total, created_at from jobs where client_id = ${clientId}
    union all select 'invoice', id, number, total, created_at from invoices where client_id = ${clientId}
    order by at desc limit 60
  `;
  const href = (r: (typeof rows)[number]) =>
    r.kind === "job" ? `/app/jobs/${r.id}` : r.kind === "invoice" ? `/app/invoices/${r.id}` : `/app/records/${r.kind}/${r.id}`;
  return rows.map((r) => ({
    key: `${r.kind}-${r.id}`,
    label: `${r.kind[0].toUpperCase()}${r.kind.slice(1)} ${r.number}`,
    at: new Date(r.at).toISOString(),
    amount: r.amount,
    href: href(r),
  }));
}

/** Whether the request or quote belongs to the manager's company. */
export async function ownsRecord(member: Member, kind: "request" | "quote", id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const rows = kind === "request"
    ? await sql`select 1 from requests where id = ${id} and company_id = ${member.companyId}`
    : await sql`select 1 from quotes where id = ${id} and company_id = ${member.companyId}`;
  return rows.length > 0;
}
