import "server-only";
import { sql } from "@/lib/db";
import type { RequestStopRow } from "@/lib/requests/edit-snapshot";

export interface AdminRequestRow {
  id: string;
  number: string;
  status: string;
  move_date: string | null;
  submitted_at: string;
  services_count: number;
  images_count: number;
  client_name: string;
  client_email: string;
  client_phone: string;
  pickup_address: string | null;
  pickup_postcode: string | null;
  has_quote: boolean;
}

export async function listRequests(
  companySlug: string,
  q = "",
): Promise<AdminRequestRow[]> {
  const like = `%${q.trim()}%`;
  return sql<AdminRequestRow[]>`
    select r.id, r.number, r.status, r.move_date, r.submitted_at,
      (select count(*)::int from request_services rs where rs.request_id = r.id) as services_count,
      (select count(*)::int from request_attachments ra where ra.request_id = r.id) as images_count,
      trim(c.first_name || ' ' || c.last_name) as client_name,
      c.email as client_email, c.phone as client_phone,
      pl.address as pickup_address, pl.postcode as pickup_postcode,
      exists (select 1 from quotes q where q.request_id = r.id) as has_quote
    from requests r
    join companies co on co.id = r.company_id
    join clients c on c.id = r.client_id
    left join request_locations pl on pl.request_id = r.id and pl.kind = 'pickup' and pl.position = 0
    where co.slug = ${companySlug}
      and (${q.trim() === ""}
        or r.number ilike ${like}
        or c.first_name ilike ${like}
        or c.last_name ilike ${like}
        or c.email ilike ${like}
        or pl.postcode ilike ${like}
        or pl.address ilike ${like})
    order by r.submitted_at desc
  `;
}

export interface AdminRequestDetail extends AdminRequestRow {
  client_id: string;
  client_first_name: string;
  client_last_name: string;
  move_time: string | null;
  needs_packing_service: boolean;
  needs_packing_materials: boolean;
  estimated_hours: string[];
  inventory_description: string;
  lead_source: string | null;
  company_name: string | null;
  marketing_email: boolean;
  marketing_sms: boolean;
  delivery_address: string | null;
  delivery_postcode: string | null;
  delivery_floor: string | null;
  delivery_has_lift: boolean | null;
  delivery_parking: string | null;
  delivery_bedrooms: number | null;
  pickup_floor: string | null;
  pickup_has_lift: boolean | null;
  pickup_parking: string | null;
  pickup_bedrooms: number | null;
  service_ids: string[];
  service_names: string[];
  files: { id: string; file_name: string; file_size: number }[];
  /** Collection 2, 3… in order (the first collection is pickup_*). */
  extra_pickups: RequestStopRow[];
  /** Delivery 2, 3… in order (the first delivery is delivery_*). */
  extra_deliveries: RequestStopRow[];
  timeline: { action: string; summary: string; created_at: string }[];
}

export async function getLatestRequestId(clientId: string): Promise<string | null> {
  const rows = await sql<{ id: string }[]>`
    select id from requests
    where client_id = ${clientId}
    order by submitted_at desc
    limit 1
  `;
  return rows[0]?.id ?? null;
}

export async function getRequestDetail(
  id: string,
): Promise<AdminRequestDetail | null> {
  const rows = await sql<AdminRequestDetail[]>`
    select r.id, r.number, r.status, r.move_date, r.move_time, r.submitted_at,
      r.needs_packing_service, r.needs_packing_materials,
      r.estimated_hours, r.inventory_description,
      ls.name as lead_source,
      c.id as client_id,
      c.first_name as client_first_name,
      c.last_name as client_last_name,
      trim(c.first_name || ' ' || c.last_name) as client_name,
      c.email as client_email, c.phone as client_phone,
      c.company_name, c.marketing_email_consent as marketing_email,
      c.marketing_sms_consent as marketing_sms,
      pl.address as pickup_address, pl.postcode as pickup_postcode,
      pl.floor as pickup_floor, pl.has_lift as pickup_has_lift,
      pl.parking_restrictions as pickup_parking, pl.bedrooms as pickup_bedrooms,
      dl.address as delivery_address, dl.postcode as delivery_postcode,
      dl.floor as delivery_floor, dl.has_lift as delivery_has_lift,
      dl.parking_restrictions as delivery_parking, dl.bedrooms as delivery_bedrooms,
      (select count(*)::int from request_services rs where rs.request_id = r.id) as services_count,
      (select count(*)::int from request_attachments ra where ra.request_id = r.id) as images_count
    from requests r
    join clients c on c.id = r.client_id
    left join lead_sources ls on ls.id = r.lead_source_id
    left join request_locations pl on pl.request_id = r.id and pl.kind = 'pickup' and pl.position = 0
    left join request_locations dl on dl.request_id = r.id and dl.kind = 'delivery' and dl.position = 0
    where r.id = ${id}
    limit 1
  `;
  const row = rows[0];
  if (!row) return null;

  const [serviceRows, fileRows, logRows, extraRows] = await Promise.all([
    sql<{ id: string; name: string }[]>`
      select s.id, s.name from request_services rs
      join services s on s.id = rs.service_id
      where rs.request_id = ${id} order by s.sort
    `,
    sql<{ id: string; file_name: string; file_size: number }[]>`
      select id, file_name, file_size from request_attachments
      where request_id = ${id} order by created_at
    `,
    sql<{ action: string; summary: string; created_at: string }[]>`
      select action, summary, created_at from activity_log
      where entity = 'request' and entity_id = ${id}
      order by created_at desc limit 20
    `,
    sql<(RequestStopRow & { kind: string })[]>`
      select kind, address, postcode, floor, has_lift, parking_restrictions, bedrooms
      from request_locations
      where request_id = ${id} and position > 0
      order by kind, position
    `,
  ]);

  return {
    ...row,
    service_ids: serviceRows.map((s) => s.id),
    service_names: serviceRows.map((s) => s.name),
    files: fileRows,
    extra_pickups: extraRows.filter((s) => s.kind === "pickup"),
    extra_deliveries: extraRows.filter((s) => s.kind === "delivery"),
    timeline: logRows,
  };
}

/** The extra collection and delivery addresses of each request (stops after the first), for route estimates. */
export async function getExtraRouteStops(
  requestIds: string[],
): Promise<Map<string, { pickups: string[]; deliveries: string[] }>> {
  const out = new Map<string, { pickups: string[]; deliveries: string[] }>();
  const ids = [...new Set(requestIds.filter(Boolean))];
  if (!ids.length) return out;
  const rows = await sql<{ request_id: string; kind: string; place: string }[]>`
    select request_id, kind,
           concat_ws(', ', nullif(trim(address), ''), nullif(trim(postcode), '')) as place
    from request_locations
    where request_id = any(${ids}::uuid[]) and position > 0
    order by request_id, kind, position
  `;
  for (const r of rows) {
    if (!r.place) continue;
    const entry = out.get(r.request_id) ?? { pickups: [], deliveries: [] };
    (r.kind === "pickup" ? entry.pickups : entry.deliveries).push(r.place);
    out.set(r.request_id, entry);
  }
  return out;
}
