import "server-only";
import { sql } from "@/lib/db";
import { isUuid } from "@/lib/funnel/validation";
import type { Member } from "@/lib/auth/member";
import { getRequestDetail } from "@/lib/requests/queries";
import { getTodaysAppointments, type Appointment } from "@/lib/team/queries";
import { hidePrices, splitInstructions, stripAmounts } from "@/lib/app/text";

/**
 * Everything the mobile app reads. The rule for a collaborator is enforced here,
 * on the server: only visits they are on, no prices (also inside free text), and no
 * job, client or request ids, which would open the client's public pages.
 */
export type AppVisit = Pick<
  Appointment,
  "id" | "kind" | "title" | "clientName" | "service" | "address" | "deliveryAddress" | "window" | "status" | "people" | "seconds"
> & {
  /** Has a visit screen. */
  open: boolean;
};

const DEFAULT_SERVICE = "Removal Service";

export async function getAppDay(member: Member, requestedDay?: string) {
  const data = await getTodaysAppointments(member.companySlug, requestedDay);
  const admin = member.role === "admin";
  const mine = admin ? data.appointments : data.appointments.filter((a) => a.people.some((p) => p.id === member.memberId));
  // The service is the job's title; a visit's own title repeats the client's name.
  const jobIds = [...new Set(mine.map((a) => a.jobId).filter((id): id is string => Boolean(id)))];
  const jobs = jobIds.length
    ? await sql<{ id: string; title: string }[]>`select id, title from jobs where id = any(${jobIds}::uuid[])`
    : [];
  const titles = new Map(jobs.map((j) => [j.id, j.title.trim()]));
  const words = admin ? (text: string) => text : hidePrices;
  const places = admin ? (text: string) => text : stripAmounts;
  const visits: AppVisit[] = mine.map((a) => ({
    id: a.id,
    kind: a.kind,
    title: words(a.title),
    clientName: a.clientName,
    service: a.kind === "visit" ? words(titles.get(a.jobId ?? "") || "") || DEFAULT_SERVICE : a.service,
    address: places(a.address),
    deliveryAddress: places(a.deliveryAddress),
    window: a.window,
    status: a.status,
    people: a.people,
    seconds: a.seconds,
    open: a.kind === "visit" && Boolean(a.jobId),
  }));
  return {
    day: data.day,
    today: data.today,
    now: data.now,
    visits,
    completed: mine.filter((a) => a.status === "completed").length,
    /** Pence, managers only. */
    worth: admin ? mine.reduce((sum, a) => sum + a.value, 0) : null,
  };
}

export type AppStop = {
  address: string;
  floor: string;
  lift: boolean | null;
  parking: string;
  bedrooms: number | null;
};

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
  };
}

export async function getAppVisit(member: Member, visitId: string) {
  if (!isUuid(visitId)) return null;
  const admin = member.role === "admin";
  if (!admin && !member.memberId) return null;
  // A collaborator's own visits: assigned to them, or with time they logged.
  const own = admin
    ? sql``
    : sql`and (
        exists (select 1 from job_visit_members vm where vm.visit_id = v.id and vm.member_id = ${member.memberId})
        or exists (select 1 from time_entries t where t.visit_id = v.id and t.member_id = ${member.memberId})
      )`;

  const [job] = await sql<
    {
      id: string; number: string; title: string; total: number; instructions: string;
      pickup_address: string | null; delivery_address: string | null;
      request_id: string | null; client_title: string; client_name: string; client_phone: string;
    }[]
  >`
    select j.id, j.number, j.title, j.total, coalesce(j.instructions, '') as instructions,
           j.pickup_address, j.delivery_address,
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

  const [lines, visits, request] = await Promise.all([
    sql<{ name: string; description: string; quantity: number; total: number }[]>`
      select name, description, quantity::float as quantity, total
      from job_line_items where job_id = ${job.id} order by sort
    `,
    sql<{ id: string; date: string | null; start: string; end: string; anytime: boolean; done: boolean; instructions: string; team: string[] }[]>`
      select v.id, to_char(v.visit_date, 'YYYY-MM-DD') as date,
             coalesce(v.start_time::text, '') as start, coalesce(v.end_time::text, '') as "end",
             v.anytime, v.status = 'done' as done, coalesce(v.instructions, '') as instructions,
             array(select m.name from job_visit_members vm join team_members m on m.id = vm.member_id
                   where vm.visit_id = v.id order by m.sort, m.name) as team
      from job_visits v
      where v.job_id = ${job.id} and v.status <> 'cancelled' ${own}
      order by (v.id = ${visitId}) desc, v.visit_date nulls last, v.sort
    `,
    job.request_id ? getRequestDetail(job.request_id) : null,
  ]);

  const words = admin ? (text: string) => text : hidePrices;
  const places = admin ? (text: string) => text : stripAmounts;
  const clean = (s: AppStop): AppStop => ({ ...s, address: places(s.address), floor: places(s.floor), parking: places(s.parking) });

  const collections = (
    request
      ? [
          stop(request.pickup_address, request.pickup_postcode, request.pickup_floor, request.pickup_has_lift, request.pickup_parking, request.pickup_bedrooms),
          ...request.extra_pickups.map((s) => stop(s.address, s.postcode, s.floor, s.has_lift, s.parking_restrictions, s.bedrooms)),
        ]
      : [stop(job.pickup_address, "")]
  ).filter((s) => s.address);
  const deliveries = (
    request
      ? [
          stop(request.delivery_address, request.delivery_postcode, request.delivery_floor, request.delivery_has_lift, request.delivery_parking, request.delivery_bedrooms),
          ...request.extra_deliveries.map((s) => stop(s.address, s.postcode, s.floor, s.has_lift, s.parking_restrictions, s.bedrooms)),
        ]
      : [stop(job.delivery_address, "")]
  ).filter((s) => s.address);
  const instructions = splitInstructions(job.instructions, deliveries.map((s) => s.address));
  if (instructions.delivery) deliveries.push(stop(instructions.delivery, ""));

  return {
    number: job.number,
    service: words(job.title.trim()) || DEFAULT_SERVICE,
    clientName: [job.client_title, job.client_name].map((v) => v.trim()).filter(Boolean).join(" "),
    clientPhone: job.client_phone,
    instructions: words(instructions.rest),
    collections: collections.map(clean),
    deliveries: deliveries.map(clean),
    lines: lines.map((l) => ({
      name: words(l.name) || "Item",
      description: words(l.description),
      quantity: l.quantity,
      total: admin ? l.total : null,
    })),
    total: admin ? job.total : null,
    visits: visits.map((v) => ({ ...v, instructions: words(v.instructions) })),
    inventory: places(request?.inventory_description?.trim() ?? ""),
  };
}
