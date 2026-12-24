import "server-only";
import { sql } from "@/lib/db";
import { isUuid } from "@/lib/funnel/validation";
import { fieldTablesReady, ownVisits } from "@/lib/app/access";
import type { Member } from "@/lib/auth/member";
import { getRequestDetail, type AdminRequestDetail } from "@/lib/requests/queries";
import { getTodaysAppointments, type Appointment } from "@/lib/team/queries";
import { categoryLabel, jobRef } from "@/lib/team/time";
import { getSheetEntries } from "@/lib/team/timesheets";
import { locate } from "@/lib/geo/geocode";
import type { Place } from "@/lib/geo/directions";
import { isPackingVisit, visitService } from "@/lib/jobs/visit-kinds";
import { crewInstructions, hidePrices, splitInstructions, stripAmounts } from "@/lib/app/text";

/**
 * Everything the mobile app reads. The rule for a collaborator is enforced here,
 * on the server: only visits they are on, no prices (also inside free text), and no
 * job, client or request ids, which would open the client's public pages.
 */
export type AppVisit = Pick<
  Appointment,
  | "id" | "kind" | "title" | "clientName" | "service" | "address" | "deliveryAddress"
  | "window" | "status" | "people" | "seconds" | "location"
> & {
  /** YYYY-MM-DD. */
  date: string;
  /** Completed without the customer's signature. */
  unsigned: boolean;
  /** Has a visit screen. */
  open: boolean;
};

export async function getAppDay(member: Member, requestedDay?: string) {
  const data = await getTodaysAppointments(member.companySlug, requestedDay);
  const admin = member.role === "admin";
  const mine = admin ? data.appointments : data.appointments.filter((a) => a.people.some((p) => p.id === member.memberId));
  const ids = mine.filter((a) => a.kind === "visit").map((a) => a.id);
  const [exact, skipped] = await Promise.all([getExactTimes(ids), getUnsignedVisits(ids)]);
  const words = admin ? (text: string) => text : hidePrices;
  const places = admin ? (text: string) => text : stripAmounts;
  const visits: AppVisit[] = mine.map((a) => {
    // The time really worked, not the half hours it pays. Colleagues' hours stay with the managers.
    const people = a.people.map((p) =>
      admin || p.id === member.memberId
        ? { ...p, seconds: exact.get(`${a.id}:${p.id}`) ?? p.seconds }
        : { ...p, seconds: 0, runningSince: null },
    );
    const visit = a.kind === "visit";
    return {
    id: a.id,
    date: data.day,
    kind: a.kind,
    title: words(a.title),
    clientName: a.clientName,
    service: visit ? visitService(a.service) : a.service,
    address: places(a.address),
    // Packing happens at the collection: the delivery address only matters on the removal day.
    deliveryAddress: visit && isPackingVisit(a.service) ? "" : places(a.deliveryAddress),
    window: a.window,
    status: a.status,
    people,
    seconds: people.reduce((sum, p) => sum + p.seconds, 0),
    location: a.location,
    unsigned: a.status === "completed" && skipped.has(a.id),
    open: visit && Boolean(a.jobId),
    };
  });
  return {
    day: data.day,
    today: data.today,
    now: data.now,
    visits,
    completed: mine.filter((a) => a.status === "completed").length,
    team: admin ? data.team.map((m) => ({ id: m.id, name: m.name })) : [],
    /** Pence, managers only. */
    worth: admin ? mine.reduce((sum, a) => sum + a.value, 0) : null,
  };
}

/** Seconds between start and the real stop, per "visit:member". Read through to_jsonb so it works before migration 0036. */
async function getExactTimes(visitIds: string[]): Promise<Map<string, number>> {
  if (!visitIds.length) return new Map();
  const rows = await sql<{ key: string; seconds: number }[]>`
    select t.visit_id || ':' || t.member_id as key,
           sum(greatest(0, extract(epoch from (
             coalesce((to_jsonb(t) ->> 'stopped_at')::timestamptz, t.ended_at, now()) - t.started_at))))::int as seconds
    from time_entries t where t.visit_id = any(${visitIds}::uuid[])
    group by 1
  `;
  return new Map(rows.map((r) => [r.key, r.seconds]));
}

async function getUnsignedVisits(visitIds: string[]): Promise<Set<string>> {
  if (!visitIds.length || !(await fieldTablesReady())) return new Set();
  const rows = await sql<{ visit_id: string }[]>`
    select visit_id from visit_signatures where visit_id = any(${visitIds}::uuid[]) and image is null
  `;
  return new Set(rows.map((r) => r.visit_id));
}

export type AppStop = {
  address: string;
  floor: string;
  lift: boolean | null;
  parking: string;
  bedrooms: number | null;
  /** For the navigation app; null until locateStops, or when the address has no known postcode. */
  place: Place | null;
};

export async function locateStops<T extends { collections: AppStop[]; deliveries: AppStop[] }>(stops: T): Promise<T> {
  const places = await locate([...stops.collections, ...stops.deliveries].map((s) => s.address));
  const at = (s: AppStop): AppStop => ({ ...s, place: places.get(s.address) ?? null });
  return { ...stops, collections: stops.collections.map(at), deliveries: stops.deliveries.map(at) };
}

function stop(
  address: string | null | undefined,
  postcode: string | null | undefined,
  floor?: string | null,
  lift?: boolean | null,
  parking?: string | null,
  bedrooms?: number | null,
): AppStop {
  return {
    address: [address, postcode].map((v) => v?.trim()).filter(Boolean).join(", "),
    floor: floor?.trim() ?? "",
    lift: lift ?? null,
    parking: parking?.trim() ?? "",
    bedrooms: bedrooms ?? null,
    place: null,
  };
}

/** Every collection and delivery of a request, with floor, lift and parking. */
export function requestStops(r: AdminRequestDetail): { collections: AppStop[]; deliveries: AppStop[] } {
  const extra = (s: AdminRequestDetail["extra_pickups"][number]) => stop(s.address, s.postcode, s.floor, s.has_lift, s.parking_restrictions, s.bedrooms);
  return {
    collections: [
      stop(r.pickup_address, r.pickup_postcode, r.pickup_floor, r.pickup_has_lift, r.pickup_parking, r.pickup_bedrooms),
      ...r.extra_pickups.map(extra),
    ].filter((s) => s.address),
    deliveries: [
      stop(r.delivery_address, r.delivery_postcode, r.delivery_floor, r.delivery_has_lift, r.delivery_parking, r.delivery_bedrooms),
      ...r.extra_deliveries.map(extra),
    ].filter((s) => s.address),
  };
}

export async function getAppVisit(member: Member, visitId: string) {
  if (!isUuid(visitId)) return null;
  const admin = member.role === "admin";
  if (!admin && !member.memberId) return null;
  const own = ownVisits(member);

  const [job] = await sql<
    {
      id: string; number: string; total: number; instructions: string; client_id: string;
      closed: boolean; visit_done: boolean; invoice_id: string | null;
      pickup_address: string | null; delivery_address: string | null; quote_inventory: string;
      request_id: string | null; client_title: string; client_name: string; client_phone: string;
    }[]
  >`
    select j.id, j.number, j.total, j.client_id, j.status in ('done', 'cancelled') as closed,
           v.status = 'done' as visit_done,
           (select i.id from invoices i where i.job_id = j.id and i.status <> 'cancelled'
            order by i.created_at limit 1) as invoice_id, coalesce(j.instructions, '') as instructions,
           coalesce(nullif(j.pickup_address, ''), j.property_address) as pickup_address, j.delivery_address,
           coalesce(q.inventory, '') as quote_inventory,
           coalesce(j.request_id, q.request_id) as request_id,
           c.title as client_title,
           trim(c.first_name || ' ' || c.last_name) as client_name,
           coalesce(nullif(c.phone_mobile, ''), c.phone, '') as client_phone
    from job_visits v
    join jobs j on j.id = v.job_id
    join clients c on c.id = j.client_id
    left join quotes q on q.id = j.quote_id
    where v.id = ${visitId} and v.status <> 'cancelled' and j.company_id = ${member.companyId} ${own}
    limit 1
  `;
  if (!job) return null;

  const ready = await fieldTablesReady();
  const [lines, visits, request, timer, crew, checklist, notes, files, openElsewhere] = await Promise.all([
    sql<{ name: string; description: string; quantity: number; total: number }[]>`
      select name, description, quantity::float as quantity, total
      from job_line_items where job_id = ${job.id} order by sort
    `,
    sql<{ id: string; title: string; date: string | null; start: string; end: string; anytime: boolean; done: boolean; instructions: string; team: string[] }[]>`
      select v.id, coalesce(v.title, '') as title, to_char(v.visit_date, 'YYYY-MM-DD') as date,
             coalesce(v.start_time::text, '') as start, coalesce(v.end_time::text, '') as "end",
             v.anytime, v.status = 'done' as done, coalesce(v.instructions, '') as instructions,
             array(select m.name from job_visit_members vm join team_members m on m.id = vm.member_id
                   where vm.visit_id = v.id order by m.sort, m.name) as team
      from job_visits v
      where v.job_id = ${job.id} and v.status <> 'cancelled' ${own}
      order by (v.id = ${visitId}) desc, v.visit_date nulls last, v.sort
    `,
    job.request_id ? getRequestDetail(job.request_id) : null,
    admin ? null : getVisitTimer(member, visitId),
    admin ? getCrewClocks(visitId) : [],
    ready ? getChecklist(visitId) : null,
    ready ? getNotes(member, job.id) : [],
    admin ? listClientFiles(job.client_id, job.request_id) : [],
    sql<{ n: number }[]>`
      select count(*)::int as n from job_visits
      where job_id = ${job.id} and id <> ${visitId} and status = 'scheduled'
    `,
  ]);

  const words = admin ? (text: string) => text : hidePrices;
  const places = admin ? (text: string) => text : stripAmounts;
  const clean = (s: AppStop): AppStop => ({ ...s, address: places(s.address), floor: places(s.floor), parking: places(s.parking) });

  const { collections, deliveries } = request
    ? requestStops(request)
    : {
        collections: [stop(job.pickup_address, "")].filter((s) => s.address),
        deliveries: [stop(job.delivery_address, "")].filter((s) => s.address),
      };
  const instructions = splitInstructions(crewInstructions(job.instructions), deliveries.map((s) => s.address));
  if (instructions.delivery) deliveries.push(stop(instructions.delivery, ""));

  const stops = await locateStops({ collections: collections.map(clean), deliveries: deliveries.map(clean) });

  return {
    id: visitId,
    number: jobRef(job.number),
    done: job.visit_done,
    /** Completing it leaves the job with no open visit: a manager then decides what happens to the job. */
    last: openElsewhere[0].n === 0,
    /** A collaborator's own clock. */
    timer,
    /** A manager keeps everyone's, and needs no team record of their own for it. */
    crew: admin ? { people: crew, now: new Date().toISOString() } : null,
    ready,
    checklist,
    notes,
    photos: [
      ...notes.flatMap((n) => n.photos.map((p) => ({ ...p, image: true }))),
      ...(request?.files ?? []).map((f) => ({ href: `/app/files/request/${f.id}`, name: f.file_name, image: true })),
      ...files.map((f) => ({ href: `/app/files/client/${f.id}`, name: f.file_name, image: f.image })),
    ],
    inventoryPhotos: (request?.files ?? []).map((f) => ({ href: `/app/files/request/${f.id}`, name: f.file_name })),
    /** Managers only: these ids also open desktop and client pages. */
    office: admin ? { jobId: job.id, clientId: job.client_id, invoiceId: job.invoice_id, closed: job.closed } : null,
    clientName: [/^(no title|none)$/i.test(job.client_title.trim()) ? "" : job.client_title, job.client_name].map((v) => v.trim()).filter(Boolean).join(" "),
    clientPhone: job.client_phone,
    instructions: words(instructions.rest),
    ...stops,
    lines: lines.map((l) => ({
      name: words(l.name) || "Item",
      description: words(l.description),
      quantity: l.quantity,
      total: admin ? l.total : null,
    })),
    total: admin ? job.total : null,
    visits: visits.map((v) => ({
      ...v,
      title: visitService(v.title),
      instructions: words(v.instructions),
    })),
    inventory: places(request?.inventory_description?.trim() || job.quote_inventory.trim()),
  };
}

/** The signed-in person's own clock on the visit, and whether they have one running somewhere else. */
async function getVisitTimer(member: Member, visitId: string) {
  if (!member.memberId) return null;
  const [row] = await sql<{ seconds: number; running: boolean; elsewhere: string | null }[]>`
    select
      coalesce(sum(greatest(0, extract(epoch from (
        coalesce((to_jsonb(t) ->> 'stopped_at')::timestamptz, t.ended_at, now()) - t.started_at))))
        filter (where t.visit_id = ${visitId}), 0)::int as seconds,
      coalesce(bool_or(t.ended_at is null and t.visit_id = ${visitId}), false) as running,
      max(coalesce(nullif(trim(c.first_name || ' ' || c.last_name), ''), initcap(t.category)))
        filter (where t.ended_at is null and t.visit_id is distinct from ${visitId}) as elsewhere
    from time_entries t
    left join jobs j on j.id = t.job_id
    left join clients c on c.id = j.client_id
    where t.member_id = ${member.memberId} and (t.visit_id = ${visitId} or t.ended_at is null)
  `;
  return { ...row, now: new Date().toISOString() };
}

export type CrewClock = { id: string; name: string; seconds: number; running: boolean };

/** Everyone on the visit (assigned, or with time on it) and their clock there. Managers only. */
async function getCrewClocks(visitId: string): Promise<CrewClock[]> {
  return sql<CrewClock[]>`
    select m.id, m.name,
           coalesce(sum(greatest(0, extract(epoch from (
             coalesce((to_jsonb(t) ->> 'stopped_at')::timestamptz, t.ended_at, now()) - t.started_at)))), 0)::int as seconds,
           coalesce(bool_or(t.id is not null and t.ended_at is null), false) as running
    from team_members m
    left join time_entries t on t.member_id = m.id and t.visit_id = ${visitId}
    where t.id is not null
       or exists (select 1 from job_visit_members vm where vm.visit_id = ${visitId} and vm.member_id = m.id)
    group by m.id, m.name, m.sort
    order by m.sort, m.name
  `;
}

export type AppChecklist = {
  id: string;
  signed: boolean;
  statement: string;
  skipReason: string;
  by: string;
  at: string;
};

async function getChecklist(visitId: string): Promise<AppChecklist | null> {
  const [row] = await sql<(Omit<AppChecklist, "at"> & { at: Date })[]>`
    select id, image is not null as signed, statement, skip_reason as "skipReason",
           collected_by_name as by, collected_at as at
    from visit_signatures where visit_id = ${visitId}
  `;
  return row ? { ...row, at: new Date(row.at).toISOString() } : null;
}

export type AppNote = {
  id: string;
  content: string;
  author: string;
  at: string;
  edited: boolean;
  /** Its author, or a manager. */
  canEdit: boolean;
  photos: { href: string; name: string }[];
};

/** Notes stay with the job, so the crew of the second day reads those of the first. */
async function getNotes(member: Member, jobId: string): Promise<AppNote[]> {
  const rows = await sql<
    { id: string; content: string; author: string; member_id: string | null; at: Date; edited: boolean; photos: { id: string; name: string }[] }[]
  >`
    select n.id, n.content, n.author_name as author, n.member_id, n.created_at as at,
           n.updated_at > n.created_at as edited,
           coalesce((select json_agg(json_build_object('id', p.id, 'name', p.file_name) order by p.created_at)
                     from visit_note_photos p where p.note_id = n.id), '[]'::json) as photos
    from visit_notes n
    where n.job_id = ${jobId} and n.company_id = ${member.companyId}
    order by n.created_at desc
  `;
  return rows.map((n) => {
    const mine = n.member_id !== null && n.member_id === member.memberId;
    const canEdit = mine || member.role === "admin";
    return {
      id: n.id,
      content: canEdit ? n.content : hidePrices(n.content),
      author: n.author,
      at: new Date(n.at).toISOString(),
      edited: n.edited,
      canEdit,
      photos: n.photos.map((p) => ({ href: `/app/files/note/${p.id}`, name: p.name })),
    };
  });
}

/** The client's own files, without the copies of the request's photos saved on the client. */
async function listClientFiles(clientId: string, requestId: string | null) {
  return sql<{ id: string; file_name: string; image: boolean }[]>`
    select f.id, f.file_name, f.mime_type like 'image/%' as image
    from client_files f
    where f.client_id = ${clientId}
      and not exists (select 1 from request_attachments a
                      where a.request_id = ${requestId}::uuid and a.file_name = f.file_name and a.file_size = f.file_size)
    order by f.created_at desc
  `;
}

/** Home › This week: time on completed visits, Monday to Sunday. A collaborator's own; a manager's whole team. */
export async function getWeekTime(member: Member, days: string[]): Promise<number> {
  const admin = member.role === "admin";
  if (!admin && !member.memberId) return 0;
  const [row] = await sql<{ seconds: number }[]>`
    select coalesce(sum(greatest(0, extract(epoch from (t.ended_at - t.started_at)))), 0)::int as seconds
    from time_entries t
    where t.company_id = ${member.companyId} and t.ended_at is not null
      and (${admin} or t.member_id = ${member.memberId})
      and (t.started_at at time zone 'Europe/London')::date between ${days[0]}::date and ${days[6]}::date
  `;
  return row.seconds;
}

export type LogEntry = {
  id: string;
  memberId: string;
  label: string;
  startedAt: string;
  endedAt: string | null;
  seconds: number;
  notes: string;
  /** Approved or paid hours are settled: shown, not edited here. */
  locked: boolean;
};

/**
 * Timesheet › Time Log of one day, the same figures as the desktop Timesheets. A collaborator
 * gets only their own entries, and nobody gets the hourly rate or what it pays.
 */
export async function getTimeLog(member: Member, day: string) {
  const admin = member.role === "admin";
  const { entries, team } = await getSheetEntries(member.companySlug, day, day);
  const mine = entries.filter((e) => admin || e.memberId === member.memberId);
  const rows: LogEntry[] = mine.map((e) => ({
    id: e.id,
    memberId: e.memberId,
    label: e.jobId ? e.clientName || e.jobTitle : categoryLabel(e.category),
    startedAt: e.startedAt,
    endedAt: e.endedAt,
    seconds: e.seconds,
    notes: admin ? e.notes : hidePrices(e.notes),
    locked: e.approved || e.paid,
  }));
  const people = admin
    ? team.filter((m) => m.active || rows.some((r) => r.memberId === m.id)).map((m) => ({ id: m.id, name: m.name }))
    : [];
  return { entries: rows, people, now: new Date().toISOString() };
}

/** The person's running clock, wherever it is. */
export async function getRunningClock(member: Member) {
  if (!member.memberId) return null;
  const [row] = await sql<{ startedAt: Date; visitId: string | null; client: string | null; category: string }[]>`
    select t.started_at as "startedAt", t.visit_id as "visitId", t.category,
           nullif(trim(c.first_name || ' ' || c.last_name), '') as client
    from time_entries t left join jobs j on j.id = t.job_id left join clients c on c.id = j.client_id
    where t.member_id = ${member.memberId} and t.ended_at is null
    limit 1
  `;
  if (!row) return null;
  return {
    visitId: row.visitId,
    label: row.client ?? categoryLabel(row.category),
    startedAt: new Date(row.startedAt).toISOString(),
    seconds: Math.max(0, Math.floor((Date.now() - new Date(row.startedAt).getTime()) / 1000)),
  };
}

/** What this person paid out of pocket: their own money, so the amount is theirs to see. */
export async function getMyExpenses(member: Member) {
  if (!member.memberId) return [];
  return sql<{ id: string; category: string; description: string; amount: number; spentOn: string; reimbursed: boolean }[]>`
    select id, category, description, amount, to_char(spent_on, 'YYYY-MM-DD') as "spentOn",
           reimbursed_at is not null as reimbursed
    from expenses where company_id = ${member.companyId} and member_id = ${member.memberId}
    order by created_at desc limit 10
  `;
}
