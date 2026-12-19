import "server-only";
import { sql } from "@/lib/db";

export interface ClientOption {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  status: string;
  address_line: string | null;
  city: string | null;
  postcode: string | null;
  country: string | null;
}

export async function listClientsForSelect(
  companySlug: string,
): Promise<ClientOption[]> {
  return sql<ClientOption[]>`
    select c.id, c.first_name, c.last_name, c.email,
           coalesce(c.phone, '') as phone,
           coalesce(c.status, 'lead') as status,
           coalesce(a.address_line, rl.address, jl.address) as address_line,
           case when a.address_line is not null then a.city end as city,
           case when a.address_line is not null then a.postcode
                when rl.address is not null then rl.postcode end as postcode,
           case when a.address_line is not null then a.country end as country
    from clients c
    join companies co on co.id = c.company_id
    left join lateral (
      select address_line, city, postcode, country
      from client_addresses
      where client_id = c.id
      order by is_primary desc, created_at asc
      limit 1
    ) a on true
    -- Clients made by the request form have no property yet: show the
    -- collection address of their latest request instead.
    left join lateral (
      select l.address, l.postcode
      from requests r
      join request_locations l on l.request_id = r.id and l.kind = 'pickup' and l.position = 0
      where r.client_id = c.id and a.address_line is null and btrim(l.address) <> ''
      order by r.submitted_at desc
      limit 1
    ) rl on true
    -- Clients imported from Jobber have neither: use the collection of their latest job.
    left join lateral (
      select coalesce(nullif(btrim(j.property_address), ''), nullif(btrim(j.pickup_address), '')) as address
      from jobs j
      where j.client_id = c.id and a.address_line is null and rl.address is null
        and (btrim(j.property_address) <> '' or btrim(j.pickup_address) <> '')
      order by j.created_at desc
      limit 1
    ) jl on true
    where co.slug = ${companySlug}
    order by c.last_name, c.first_name
    limit 500
  `;
}

/** One address the client has used: a saved property or a stop of one of their requests. */
export interface ClientPropertyOption {
  address: string;
  /** "Property", "Collection · REQ-0012", "Delivery · #837"… */
  label: string;
  primary: boolean;
}

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Every address on file for a client: properties first, then request and job addresses (newest first), without repeats. */
export async function listClientProperties(
  clientId: string,
  companyId: string,
): Promise<ClientPropertyOption[]> {
  const [props, stops] = await Promise.all([
    sql<{ line: string; is_primary: boolean; label: string; name: string }[]>`
      select concat_ws(', ', nullif(btrim(a.address_line), ''), nullif(btrim(a.street_2), ''),
                       nullif(btrim(a.city), ''), nullif(btrim(a.postcode), '')) as line,
             a.is_primary, a.label, a.name
      from client_addresses a
      join clients c on c.id = a.client_id
      where a.client_id = ${clientId} and c.company_id = ${companyId}
      order by a.is_primary desc, a.created_at asc
    `,
    sql<{ line: string; kind: string; number: string }[]>`
      select line, kind, number from (
        select concat_ws(', ', nullif(btrim(l.address), ''), nullif(btrim(l.postcode), '')) as line,
               l.kind, r.number, r.submitted_at as at,
               case l.kind when 'pickup' then 0 else 1 end as k, l.position as pos
        from requests r
        join request_locations l on l.request_id = r.id
        where r.client_id = ${clientId} and r.company_id = ${companyId}
          and btrim(l.address) <> ''
        union all
        select btrim(x.line), x.kind,
               case when j.number ~ '^[0-9]+$' then '#' || j.number else j.number end,
               j.created_at, x.k, 0
        from jobs j
        cross join lateral (values
          (j.property_address, 'property', 0),
          (j.pickup_address, 'pickup', 1),
          (j.delivery_address, 'delivery', 2)
        ) as x(line, kind, k)
        where j.client_id = ${clientId} and j.company_id = ${companyId}
          and btrim(x.line) <> ''
      ) s
      order by at desc, k asc, pos asc
    `,
  ]);
  const seen = new Set<string>();
  const out: ClientPropertyOption[] = [];
  for (const p of props) {
    const key = squash(p.line);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const tag = p.name?.trim() || (p.label && p.label !== "Other" ? p.label : "");
    out.push({ address: p.line, label: tag ? `Property · ${tag}` : "Property", primary: p.is_primary });
  }
  for (const s of stops) {
    const key = squash(s.line);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({
      address: s.line,
      label: `${s.kind === "pickup" ? "Collection" : s.kind === "delivery" ? "Delivery" : "Property"} · ${s.number}`,
      primary: false,
    });
  }
  return out;
}

export interface ClientDetails extends ClientOption {
  company_name: string | null;
}

export async function getClientDetails(
  clientId: string,
): Promise<ClientDetails | null> {
  const rows = await sql<ClientDetails[]>`
    select c.id, c.first_name, c.last_name, c.email,
           coalesce(c.phone, '') as phone,
           coalesce(c.status, 'lead') as status,
           c.company_name,
           a.address_line as address_line,
           a.city as city,
           a.postcode as postcode,
           a.country as country
    from clients c
    left join lateral (
      select address_line, city, postcode, country
      from client_addresses
      where client_id = c.id
      order by is_primary desc, created_at asc
      limit 1
    ) a on true
    where c.id = ${clientId}
    limit 1
  `;
  return rows[0] ?? null;
}

export interface ClientRow {
  id: string;
  first_name: string;
  last_name: string;
  company_name: string | null;
  email: string;
  phone: string;
  created_at: string;
  requests_count: number;
  quotes_count: number;
  jobs_count: number;
  invoices_count: number;
}

export async function listClients(
  companySlug: string,
  q: string,
): Promise<ClientRow[]> {
  const like = `%${q.trim()}%`;
  return sql<ClientRow[]>`
    select c.id, c.first_name, c.last_name, c.company_name, c.email, c.phone,
           c.created_at,
      (select count(*)::int from requests r where r.client_id = c.id) as requests_count,
      (select count(*)::int from quotes q where q.client_id = c.id) as quotes_count,
      (select count(*)::int from jobs j where j.client_id = c.id) as jobs_count,
      (select count(*)::int from invoices i where i.client_id = c.id) as invoices_count
    from clients c
    join companies co on co.id = c.company_id
    where co.slug = ${companySlug}
      and (${q.trim() === ""}
        or c.first_name ilike ${like}
        or c.last_name ilike ${like}
        or c.email ilike ${like}
        or c.phone ilike ${like})
    order by c.created_at desc
    limit 100
  `;
}

export type ClientContact = {
  id: string;
  number: number | null;
  firstName: string;
  lastName: string;
  companyName: string;
  email: string;
  phone: string;
};

/** What the editable Client box on quote, job and invoice pages shows and edits. */
export async function getClientContact(clientId: string): Promise<ClientContact | null> {
  const rows = await sql<ClientContact[]>`
    select id, number, first_name as "firstName", last_name as "lastName",
           coalesce(company_name, '') as "companyName", email::text as email, phone
    from clients where id = ${clientId} limit 1
  `;
  return rows[0] ?? null;
}
