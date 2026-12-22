import "server-only";
import { sql } from "@/lib/db";
import { isUuid } from "@/lib/funnel/validation";
import type { Member } from "@/lib/auth/member";
import { getRequestDetail } from "@/lib/requests/queries";
import { getTodaysAppointments, type Appointment } from "@/lib/team/queries";

/**
 * Everything the mobile app reads. The rule for a collaborator is enforced here,
 * on the server: only visits and jobs they are on, and no prices at all.
 */
export type AppVisit = Omit<Appointment, "value" | "href" | "route" | "location" | "clientId" | "color">;

export async function getAppDay(member: Member, requestedDay?: string) {
  const data = await getTodaysAppointments(member.companySlug, requestedDay);
  const mine =
    member.role === "admin"
      ? data.appointments
      : data.appointments.filter((a) => a.people.some((p) => p.id === member.memberId));
  const visits: AppVisit[] = mine.map(({ value: _v, href: _h, route: _r, location: _l, clientId: _c, color: _k, ...rest }) => rest);
  return {
    day: data.day,
    today: data.today,
    now: data.now,
    visits,
    completed: mine.filter((a) => a.status === "completed").length,
    /** Pence, managers only. */
    worth: member.role === "admin" ? mine.reduce((sum, a) => sum + a.value, 0) : null,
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

export async function getAppJob(member: Member, jobId: string) {
  if (!isUuid(jobId)) return null;
  const admin = member.role === "admin";
  if (!admin) {
    if (!member.memberId) return null;
    const [mine] = await sql`
      select 1 from job_visits v
      where v.job_id = ${jobId} and v.status <> 'cancelled' and (
        exists (select 1 from job_visit_members vm where vm.visit_id = v.id and vm.member_id = ${member.memberId})
        or exists (select 1 from time_entries t where t.visit_id = v.id and t.member_id = ${member.memberId})
      )
      limit 1
    `;
    if (!mine) return null;
  }

  const [job] = await sql<
    {
      id: string; number: string; title: string; total: number;
      pickup_address: string | null; delivery_address: string | null;
      request_id: string | null; client_name: string; client_phone: string;
    }[]
  >`
    select j.id, j.number, j.title, j.total, j.pickup_address, j.delivery_address,
           coalesce(j.request_id, q.request_id) as request_id,
           trim(c.first_name || ' ' || c.last_name) as client_name,
           coalesce(nullif(c.phone_mobile, ''), c.phone, '') as client_phone
    from jobs j
    join clients c on c.id = j.client_id
    left join quotes q on q.id = j.quote_id
    where j.id = ${jobId} and j.company_id = ${member.companyId}
    limit 1
  `;
  if (!job) return null;

  const [lines, visits, request] = await Promise.all([
    sql<{ name: string; description: string; quantity: number; total: number }[]>`
      select name, description, quantity::float as quantity, total
      from job_line_items where job_id = ${jobId} order by sort
    `,
    sql<{ id: string; title: string; date: string | null; start: string; end: string; anytime: boolean; done: boolean; instructions: string; team: string[] }[]>`
      select v.id, v.title, to_char(v.visit_date, 'YYYY-MM-DD') as date,
             coalesce(v.start_time::text, '') as start, coalesce(v.end_time::text, '') as "end",
             v.anytime, v.status = 'done' as done, coalesce(v.instructions, '') as instructions,
             array(select m.name from job_visit_members vm join team_members m on m.id = vm.member_id
                   where vm.visit_id = v.id order by m.sort, m.name) as team
      from job_visits v
      where v.job_id = ${jobId} and v.status <> 'cancelled'
      order by v.visit_date nulls last, v.sort
    `,
    job.request_id ? getRequestDetail(job.request_id) : null,
  ]);

  const collections = request
    ? [
        stop(request.pickup_address, request.pickup_postcode, request.pickup_floor, request.pickup_has_lift, request.pickup_parking, request.pickup_bedrooms),
        ...request.extra_pickups.map((s) => stop(s.address, s.postcode, s.floor, s.has_lift, s.parking_restrictions, s.bedrooms)),
      ]
    : [stop(job.pickup_address, "")];
  const deliveries = request
    ? [
        stop(request.delivery_address, request.delivery_postcode, request.delivery_floor, request.delivery_has_lift, request.delivery_parking, request.delivery_bedrooms),
        ...request.extra_deliveries.map((s) => stop(s.address, s.postcode, s.floor, s.has_lift, s.parking_restrictions, s.bedrooms)),
      ]
    : [stop(job.delivery_address, "")];

  return {
    id: job.id,
    number: job.number,
    title: job.title,
    clientName: job.client_name,
    clientPhone: job.client_phone,
    collections: collections.filter((s) => s.address),
    deliveries: deliveries.filter((s) => s.address),
    lines: lines.map((l) => ({
      name: l.name,
      description: l.description,
      quantity: l.quantity,
      total: admin ? l.total : null,
    })),
    total: admin ? job.total : null,
    visits,
    inventory: request?.inventory_description?.trim() ?? "",
  };
}
