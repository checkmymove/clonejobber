// Timesheets pages (Jobber Timesheets, Approve timesheets, Confirm payroll): reads.
import "server-only";
import { sql } from "@/lib/db";
import { toDateInput } from "@/lib/format";
import { daysBetween } from "@/lib/finance/ranges";
import { listTeam, type TeamMember } from "./queries";
import { entryPrice, entrySeconds, type DurationFormat } from "./time";

export type TimesheetSettings = { durationFormat: DurationFormat; weekStartDay: number };

export const DEFAULT_TIMESHEET_SETTINGS: TimesheetSettings = { durationFormat: "hours_minutes", weekStartDay: 1 };

export async function getTimesheetSettings(companySlug: string): Promise<TimesheetSettings> {
  const rows = await sql<{ duration_format: DurationFormat; week_start_day: number }[]>`
    select s.duration_format, s.week_start_day
    from timesheet_settings s join companies co on co.id = s.company_id
    where co.slug = ${companySlug}
  `;
  const r = rows[0];
  return r ? { durationFormat: r.duration_format, weekStartDay: r.week_start_day } : DEFAULT_TIMESHEET_SETTINGS;
}

/** One time entry as the Day and Week views show it. */
export type SheetEntry = {
  id: string;
  memberId: string;
  memberName: string;
  jobId: string | null;
  jobNumber: string | null;
  jobTitle: string;
  clientName: string;
  visitId: string | null;
  /** "9:00 - 11:00" of the visit the time was logged on. */
  scheduled: string;
  category: string;
  notes: string;
  day: string;
  startedAt: string;
  endedAt: string | null;
  seconds: number;
  hourlyRate: number;
  /** Pence. */
  price: number;
  approved: boolean;
  paid: boolean;
};

type EntryRow = {
  id: string;
  member_id: string;
  member_name: string;
  job_id: string | null;
  job_number: string | null;
  job_title: string | null;
  client_name: string | null;
  visit_id: string | null;
  visit_start: string | null;
  visit_end: string | null;
  visit_anytime: boolean | null;
  category: string;
  notes: string;
  day: string | Date;
  started_at: string;
  ended_at: string | null;
  hourly_rate: number;
  approved_at: string | null;
  paid_at: string | null;
};

function toSheetEntry(r: EntryRow, now: Date): SheetEntry {
  const seconds = entrySeconds(r.started_at, r.ended_at, now);
  return {
    id: r.id,
    memberId: r.member_id,
    memberName: r.member_name,
    jobId: r.job_id,
    jobNumber: r.job_number,
    jobTitle: r.job_title || "Job",
    clientName: r.client_name ?? "",
    visitId: r.visit_id,
    scheduled:
      r.visit_id && !r.visit_anytime && r.visit_start
        ? `${r.visit_start}${r.visit_end ? ` - ${r.visit_end}` : ""}`
        : "",
    category: r.category,
    notes: r.notes,
    day: toDateInput(r.day),
    startedAt: new Date(r.started_at).toISOString(),
    endedAt: r.ended_at ? new Date(r.ended_at).toISOString() : null,
    seconds,
    hourlyRate: r.hourly_rate,
    price: r.ended_at ? entryPrice(seconds, r.hourly_rate) : 0,
    approved: Boolean(r.approved_at),
    paid: Boolean(r.paid_at),
  };
}

/** Every entry started on London days from `from` to `to`, oldest first. */
export async function getSheetEntries(
  companySlug: string,
  from: string,
  to: string,
): Promise<{ days: string[]; entries: SheetEntry[]; team: TeamMember[] }> {
  const now = new Date();
  const [team, rows] = await Promise.all([
    listTeam(companySlug, true),
    sql<EntryRow[]>`
      select t.id, t.member_id, m.name as member_name, t.job_id, j.number as job_number,
             j.title as job_title,
             nullif(trim(coalesce(c.first_name, '') || ' ' || coalesce(c.last_name, '')), '') as client_name,
             t.visit_id, v.start_time as visit_start, v.end_time as visit_end, v.anytime as visit_anytime,
             t.category, t.notes,
             (t.started_at at time zone 'Europe/London')::date as day, t.started_at, t.ended_at,
             coalesce(t.hourly_rate, m.hourly_rate)::float as hourly_rate,
             t.approved_at, t.paid_at
      from time_entries t
      join team_members m on m.id = t.member_id
      join companies co on co.id = t.company_id
      left join jobs j on j.id = t.job_id
      left join clients c on c.id = j.client_id
      left join job_visits v on v.id = t.visit_id
      where co.slug = ${companySlug}
        and (t.started_at at time zone 'Europe/London')::date between ${from}::date and ${to}::date
      order by t.started_at
    `,
  ]);
  return { days: daysBetween(from, to), entries: rows.map((r) => toSheetEntry(r, now)), team };
}

// ------------------------------------------------------------- approvals

export type DayTotal = { day: string; seconds: number; approved: boolean };

export type ApprovalPerson = { id: string; name: string; days: DayTotal[] };

/** Finished entries not yet approved, per person and London day. */
export async function getApprovalQueue(companySlug: string): Promise<{ people: ApprovalPerson[]; idle: TeamMember[] }> {
  const [team, rows] = await Promise.all([
    listTeam(companySlug, true),
    sql<{ member_id: string; day: string | Date; seconds: number }[]>`
      select t.member_id, (t.started_at at time zone 'Europe/London')::date as day,
             sum(extract(epoch from (t.ended_at - t.started_at)))::int as seconds
      from time_entries t join companies co on co.id = t.company_id
      where co.slug = ${companySlug} and t.ended_at is not null and t.approved_at is null
      group by 1, 2
      order by 2
    `,
  ]);
  const people: ApprovalPerson[] = [];
  const idle: TeamMember[] = [];
  for (const m of team) {
    const days = rows
      .filter((r) => r.member_id === m.id)
      .map((r) => ({ day: toDateInput(r.day), seconds: r.seconds, approved: false }));
    if (days.length) people.push({ id: m.id, name: m.name, days });
    else if (m.active) idle.push(m);
  }
  return { people, idle };
}

// --------------------------------------------------------------- payroll

export type PayrollRow = {
  id: string;
  name: string;
  active: boolean;
  /** Unpaid finished hours. */
  seconds: number;
  /** Pence earned on them. */
  labour: number;
  /** Pence of expenses they paid that are not reimbursed yet. */
  expenses: number;
};

export async function getPayroll(companySlug: string): Promise<PayrollRow[]> {
  const [team, hours, expenses] = await Promise.all([
    listTeam(companySlug, true),
    sql<{ member_id: string; seconds: number; labour: number }[]>`
      select t.member_id,
             sum(extract(epoch from (t.ended_at - t.started_at)))::int as seconds,
             sum(round(coalesce(t.hourly_rate, m.hourly_rate) * 100
                       * extract(epoch from (t.ended_at - t.started_at)) / 3600))::int as labour
      from time_entries t
      join team_members m on m.id = t.member_id
      join companies co on co.id = t.company_id
      where co.slug = ${companySlug} and t.ended_at is not null and t.paid_at is null
      group by 1
    `,
    sql<{ member_id: string; amount: number }[]>`
      select e.member_id, sum(e.amount)::int as amount
      from expenses e join companies co on co.id = e.company_id
      where co.slug = ${companySlug} and e.member_id is not null and e.reimbursed_at is null
      group by 1
    `,
  ]);
  return team
    .map((m) => ({
      id: m.id,
      name: m.name,
      active: m.active,
      seconds: hours.find((h) => h.member_id === m.id)?.seconds ?? 0,
      labour: hours.find((h) => h.member_id === m.id)?.labour ?? 0,
      expenses: expenses.find((e) => e.member_id === m.id)?.amount ?? 0,
    }))
    .filter((r) => r.active || r.seconds > 0 || r.expenses > 0);
}

export type PayrollDay = DayTotal & { labour: number };

export type PayrollExpense = {
  id: string;
  spentOn: string;
  description: string;
  amount: number;
  jobId: string | null;
  jobNumber: string | null;
};

export type PayrollMember = {
  id: string;
  name: string;
  hourlyRate: number;
  days: PayrollDay[];
  expenses: PayrollExpense[];
  lastPaid: string | null;
};

/** One person's unpaid days (approved or not) and their unreimbursed expenses. */
export async function getPayrollMember(companySlug: string, memberId: string): Promise<PayrollMember | null> {
  const member = await sql<{ id: string; name: string; hourly_rate: number }[]>`
    select m.id, m.name, m.hourly_rate::float as hourly_rate
    from team_members m join companies co on co.id = m.company_id
    where co.slug = ${companySlug} and m.id = ${memberId}
  `;
  if (!member[0]) return null;
  const [days, expenses, last] = await Promise.all([
    sql<{ day: string | Date; seconds: number; labour: number; approved: boolean }[]>`
      select (t.started_at at time zone 'Europe/London')::date as day,
             sum(extract(epoch from (t.ended_at - t.started_at)))::int as seconds,
             sum(round(coalesce(t.hourly_rate, m.hourly_rate) * 100
                       * extract(epoch from (t.ended_at - t.started_at)) / 3600))::int as labour,
             bool_and(t.approved_at is not null) as approved
      from time_entries t join team_members m on m.id = t.member_id
      where t.member_id = ${memberId} and t.ended_at is not null and t.paid_at is null
      group by 1 order by 1
    `,
    sql<{ id: string; spent_on: string | Date; description: string; vendor: string; amount: number; job_id: string | null; job_number: string | null }[]>`
      select e.id, e.spent_on, e.description, e.vendor, e.amount, e.job_id, j.number as job_number
      from expenses e left join jobs j on j.id = e.job_id
      where e.member_id = ${memberId} and e.reimbursed_at is null
      order by e.spent_on, e.created_at
    `,
    sql<{ paid_at: string | null }[]>`
      select max(paid_at) as paid_at from time_entries where member_id = ${memberId}
    `,
  ]);
  return {
    id: member[0].id,
    name: member[0].name,
    hourlyRate: member[0].hourly_rate,
    days: days.map((d) => ({ day: toDateInput(d.day), seconds: d.seconds, labour: d.labour, approved: d.approved })),
    expenses: expenses.map((e) => ({
      id: e.id,
      spentOn: toDateInput(e.spent_on),
      description: e.description || e.vendor || "Expense",
      amount: e.amount,
      jobId: e.job_id,
      jobNumber: e.job_number,
    })),
    lastPaid: last[0]?.paid_at ? new Date(last[0].paid_at).toISOString() : null,
  };
}

// ------------------------------------------------------- scheduled visits

/** A visit on the schedule, shown under each assigned person even before time is logged. */
export type ScheduledVisit = {
  visitId: string;
  jobId: string;
  jobNumber: string;
  jobTitle: string;
  clientName: string;
  date: string;
  start: string;
  end: string;
  anytime: boolean;
  done: boolean;
  memberIds: string[];
};

/** Visits (not cancelled) dated between two London days, with who is assigned. */
export async function getScheduledVisits(companySlug: string, from: string, to: string): Promise<ScheduledVisit[]> {
  const rows = await sql<{
    id: string;
    job_id: string;
    number: string;
    title: string;
    client: string;
    visit_date: string | Date;
    start_time: string;
    end_time: string;
    anytime: boolean;
    status: string;
    members: string[] | null;
  }[]>`
    select v.id, j.id as job_id, j.number, coalesce(nullif(j.title, ''), 'Job') as title,
           trim(coalesce(c.first_name, '') || ' ' || coalesce(c.last_name, '')) as client,
           v.visit_date, v.start_time, v.end_time, v.anytime, v.status,
           array_remove(array_agg(vm.member_id), null)::text[] as members
    from job_visits v
    join jobs j on j.id = v.job_id
    join companies co on co.id = j.company_id
    left join clients c on c.id = j.client_id
    left join job_visit_members vm on vm.visit_id = v.id
    where co.slug = ${companySlug} and v.status <> 'cancelled' and j.status <> 'cancelled'
      and v.visit_date between ${from}::date and ${to}::date
    group by v.id, j.id, c.id
    order by v.visit_date, v.anytime desc, v.start_time
  `;
  return rows.map((r) => ({
    visitId: r.id,
    jobId: r.job_id,
    jobNumber: r.number,
    jobTitle: r.title,
    clientName: r.client,
    date: toDateInput(r.visit_date),
    start: r.start_time,
    end: r.end_time,
    anytime: r.anytime || !r.start_time,
    done: r.status === "done",
    memberIds: r.members ?? [],
  }));
}
