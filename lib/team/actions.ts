"use server";

import { revalidatePath } from "next/cache";
import { requireManager } from "@/lib/auth/member";
import { canManageAccess } from "@/lib/auth/access";
import { syncLogin } from "@/lib/auth/logins";
import { requireAdmin } from "@/lib/auth/session";
import { getCompanyId } from "@/lib/company";
import { sql } from "@/lib/db";
import { isIsoDate } from "@/lib/schedule/dates";
import { toDateInput, todayLondonInput } from "@/lib/format";
import {
  approvalLimit,
  isTimeCategory,
  jobRef,
  parseEntryTiming,
  parseManualEntry,
  type DurationFormat,
  type EntryTimingInput,
  type ManualEntryInput,
} from "./time";
import { startClock, stopClock, syncAssigneeText } from "./clock";
import { parseHourlyRate, validateMember, type MemberInput } from "./member";

export type TeamActionResult = { ok: boolean; message?: string };

function refresh(jobId?: string | null) {
  revalidatePath("/");
  revalidatePath("/agenda");
  revalidatePath("/equipa");
  revalidatePath("/servicos");
  revalidatePath("/horas", "layout");
  if (jobId) revalidatePath(`/servicos/${jobId}`);
}

async function companyOrFail(): Promise<string | null> {
  await requireAdmin();
  return getCompanyId();
}

/** For what the field app offers too: the owner, or a team admin signed in to the app. */
async function managerOrFail(): Promise<{ companyId: string; actor: string }> {
  const member = await requireManager();
  // Written to the entry's history. The main account's edits keep the name they already used.
  return { companyId: member.companyId, actor: member.main ? "" : member.name };
}

const OWNER_ONLY: TeamActionResult = { ok: false, message: "Only the owner can change an administrator." };

/** Whether whoever is asking may change this person's record. An admin changes users, and their own details. */
async function mayChange(memberId: string): Promise<boolean> {
  const actor = await requireManager();
  const [target] = await sql<{ role: string }[]>`
    select role from team_members where id = ${memberId} and company_id = ${actor.companyId}
  `;
  return Boolean(target) && (canManageAccess(actor.rank, target.role) || memberId === actor.memberId);
}

async function visitJob(companyId: string, visitId: string): Promise<string | null> {
  const rows = await sql<{ job_id: string }[]>`
    select v.job_id from job_visits v
    join jobs j on j.id = v.job_id
    where v.id = ${visitId} and j.company_id = ${companyId}
    limit 1
  `;
  return rows[0]?.job_id ?? null;
}

async function memberExists(companyId: string, memberId: string): Promise<boolean> {
  const rows = await sql`select 1 from team_members where id = ${memberId} and company_id = ${companyId}`;
  return rows.length > 0;
}

export async function assignVisitMembersAction(
  visitId: string,
  memberIds: string[],
): Promise<TeamActionResult> {
  const companyId = await companyOrFail();
  if (!companyId) return { ok: false, message: "Company not found." };
  const jobId = await visitJob(companyId, visitId);
  if (!jobId) return { ok: false, message: "Visit not found." };
  const ids = [...new Set(memberIds)];
  await sql.begin(async (tx) => {
    const valid = ids.length
      ? await tx<{ id: string }[]>`
          select id from team_members where company_id = ${companyId} and id = any(${ids}::uuid[])
        `
      : [];
    await tx`delete from job_visit_members where visit_id = ${visitId}`;
    for (const m of valid) {
      await tx`insert into job_visit_members (visit_id, member_id) values (${visitId}, ${m.id})`;
    }
    await syncAssigneeText(tx, visitId);
  });
  refresh(jobId);
  return { ok: true };
}

/** Jobber "Clock in" on a visit. Clocking in elsewhere first stops the running clock. */
export async function clockInAction(memberId: string, visitId: string): Promise<TeamActionResult> {
  const companyId = await companyOrFail();
  if (!companyId) return { ok: false, message: "Company not found." };
  const jobId = await visitJob(companyId, visitId);
  if (!jobId) return { ok: false, message: "Visit not found." };
  if (!(await memberExists(companyId, memberId))) return { ok: false, message: "Team member not found." };
  await sql.begin((tx) => startClock(tx, { companyId, memberId, jobId, visitId }));
  refresh(jobId);
  return { ok: true };
}

export async function clockOutAction(memberId: string): Promise<TeamActionResult> {
  const companyId = await companyOrFail();
  if (!companyId) return { ok: false, message: "Company not found." };
  const stopped = await stopClock(sql, companyId, memberId);
  if (!stopped) return { ok: false, message: "No clock running." };
  refresh(stopped.jobId);
  return { ok: true };
}

/** Where time goes: a job (and maybe one of its visits), or a category such as General. */
export type EntryTarget = { jobId: string | null; visitId: string | null; category: string };

/** Checks a target belongs to the company; a job's visit must be one of its own. */
async function checkTarget(companyId: string, target: EntryTarget): Promise<TeamActionResult> {
  if (!isTimeCategory(target.category)) return { ok: false, message: "Choose a job or a category." };
  if (!target.jobId) return target.visitId ? { ok: false, message: "Choose the visit's job." } : { ok: true };
  const job = await sql`select 1 from jobs where id = ${target.jobId} and company_id = ${companyId}`;
  if (!job[0]) return { ok: false, message: "Job not found." };
  if (target.visitId && (await visitJob(companyId, target.visitId)) !== target.jobId) {
    return { ok: false, message: "Visit not found." };
  }
  return { ok: true };
}

export async function addTimeEntryAction(
  input: ManualEntryInput & { memberId: string; visitId: string | null; jobId: string | null; notes: string; category?: string },
): Promise<TeamActionResult> {
  const { companyId, actor } = await managerOrFail();
  const parsed = parseManualEntry(input);
  if (!parsed.ok) return parsed;
  if (!(await memberExists(companyId, input.memberId))) return { ok: false, message: "Choose a team member." };
  const target: EntryTarget = { jobId: input.jobId || null, visitId: input.visitId || null, category: input.category ?? "general" };
  const checked = await checkTarget(companyId, target);
  if (!checked.ok) return checked;
  if (input.notes.length > 2000) return { ok: false, message: "Notes are too long." };
  await sql.begin(async (tx) => {
    await tx`select set_config('jobtogo.actor', ${actor}, true)`;
    await tx`
    insert into time_entries (company_id, member_id, job_id, visit_id, category, started_at, ended_at, notes, hourly_rate)
    select ${companyId}, ${input.memberId}, ${target.jobId}, ${target.visitId}, ${target.category},
           s.at, s.at + make_interval(mins => ${parsed.minutes}::int), ${input.notes.trim()},
           (select nullif(m.hourly_rate, 0) from team_members m where m.id = ${input.memberId})
    from (select (${parsed.date}::date + ${parsed.start}::time) at time zone 'Europe/London' as at) s
  `;
  });
  refresh(target.jobId);
  return { ok: true };
}

/**
 * Timesheets "Clock in": on a visit (same as the dashboard), on a job, or on General time.
 * A clock already running for the person stops first.
 */
export async function clockInOnAction(memberId: string, target: EntryTarget): Promise<TeamActionResult> {
  if (target.visitId) return clockInAction(memberId, target.visitId);
  const companyId = await companyOrFail();
  if (!companyId) return { ok: false, message: "Company not found." };
  if (!(await memberExists(companyId, memberId))) return { ok: false, message: "Team member not found." };
  const checked = await checkTarget(companyId, target);
  if (!checked.ok) return checked;
  await sql.begin((tx) =>
    startClock(tx, { companyId, memberId, jobId: target.jobId, visitId: null, category: target.category }),
  );
  refresh(target.jobId);
  return { ok: true };
}

/**
 * Admin corrects an entry (Labour card or Timesheets): who, when, how long, at what rate,
 * on which job or visit, and its notes. Fields left null weren't touched. One update, so
 * the entry's history records one edit. Totals per visit, job and dashboard follow.
 */
export async function updateTimeEntryAction(
  entryId: string,
  input: {
    memberId: string;
    timing: EntryTimingInput | null;
    hourlyRate: string | null;
    target?: EntryTarget | null;
    notes?: string | null;
  },
): Promise<TeamActionResult> {
  const { companyId, actor } = await managerOrFail();
  const timing = input.timing ? parseEntryTiming(input.timing) : null;
  if (timing && !timing.ok) return timing;
  const rate = input.hourlyRate === null ? null : parseHourlyRate(input.hourlyRate);
  if (rate && !rate.ok) return rate;
  if (!(await memberExists(companyId, input.memberId))) return { ok: false, message: "Choose a team member." };
  const target = input.target ?? null;
  if (target) {
    const checked = await checkTarget(companyId, target);
    if (!checked.ok) return checked;
  }
  const notes = input.notes ?? null;
  if (notes !== null && notes.length > 2000) return { ok: false, message: "Notes are too long." };

  const timingOn = Boolean(timing);
  const date = timing ? timing.date : "2000-01-01";
  const start = timing ? timing.start : "00:00";
  const minutes = timing ? timing.minutes : null;
  const rateOn = Boolean(rate);
  // Blank = no rate of its own: the entry follows the person's current rate.
  const rateValue = rate && input.hourlyRate?.trim() ? rate.rate : null;

  let jobs: (string | null)[] = [];
  try {
    const result = await sql.begin(async (tx): Promise<TeamActionResult> => {
      await tx`select set_config('jobtogo.actor', ${actor}, true)`;
      const current = await tx<{ job_id: string | null; ended_at: string | null }[]>`
        select job_id, ended_at from time_entries
        where id = ${entryId} and company_id = ${companyId} for update
      `;
      if (!current[0]) return { ok: false, message: "Entry not found." };
      jobs = [current[0].job_id, target?.jobId ?? null];
      if (timing && timing.minutes === null && current[0].ended_at) {
        return { ok: false, message: "This clock was stopped meanwhile. Reload the page and try again." };
      }
      const moved = await tx`
        update time_entries t set
          started_at = case when ${timingOn} then s.at else t.started_at end,
          ended_at = case when ${timingOn}
                          then case when ${minutes}::int is null then null
                                    else s.at + make_interval(mins => ${minutes}::int) end
                          else t.ended_at end,
          member_id = ${input.memberId},
          hourly_rate = case when ${rateOn} then ${rateValue}::numeric else t.hourly_rate end,
          job_id = case when ${Boolean(target)} then ${target?.jobId ?? null}::uuid else t.job_id end,
          visit_id = case when ${Boolean(target)} then ${target?.visitId ?? null}::uuid else t.visit_id end,
          category = case when ${Boolean(target)} then ${target?.category ?? "general"} else t.category end,
          notes = case when ${notes !== null} then ${notes?.trim() ?? ""} else t.notes end,
          updated_at = now()
        from (select (${date}::date + ${start}::time) at time zone 'Europe/London' as at) s
        where t.id = ${entryId}
          and (not ${timingOn} or ${minutes}::int is not null or s.at <= now())
        returning t.id
      `;
      if (!moved[0]) return { ok: false, message: "A running clock can't start in the future." };
      return { ok: true };
    });
    if (!result.ok) return result;
  } catch (error) {
    // time_entries_one_running_idx: one running clock per person.
    if ((error as { code?: string })?.code === "23505") {
      return { ok: false, message: "This person already has a clock running. Stop it first." };
    }
    throw error;
  }
  for (const id of new Set(jobs)) refresh(id);
  return { ok: true };
}

export async function deleteTimeEntryAction(entryId: string): Promise<TeamActionResult> {
  const { companyId } = await managerOrFail();
  const rows = await sql<{ job_id: string | null }[]>`
    delete from time_entries where id = ${entryId} and company_id = ${companyId}
    returning job_id
  `;
  if (!rows[0]) return { ok: false, message: "Entry not found." };
  refresh(rows[0].job_id);
  return { ok: true };
}

export async function addTeamMemberAction(name: string, email = ""): Promise<TeamActionResult> {
  const companyId = await companyOrFail();
  if (!companyId) return { ok: false, message: "Company not found." };
  const clean = name.trim().replace(/\s+/g, " ");
  if (!clean) return { ok: false, message: "Enter a name." };
  if (clean.length > 80) return { ok: false, message: "Name is too long." };
  const mail = email.trim();
  if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return { ok: false, message: "Enter a valid email address." };
  const rows = await sql`
    insert into team_members (company_id, name, email, sort)
    values (${companyId}, ${clean}, ${mail},
            (select coalesce(max(sort), 0) + 1 from team_members where company_id = ${companyId}))
    on conflict (company_id, name) do update set active = true, updated_at = now()
    returning id
  `;
  if (!rows[0]) return { ok: false, message: "Could not add team member." };
  refresh();
  return { ok: true };
}

export async function renameTeamMemberAction(memberId: string, name: string): Promise<TeamActionResult> {
  const companyId = await companyOrFail();
  if (!companyId) return { ok: false, message: "Company not found." };
  if (!(await mayChange(memberId))) return OWNER_ONLY;
  const clean = name.trim().replace(/\s+/g, " ");
  if (!clean) return { ok: false, message: "Enter a name." };
  try {
    const visits = await sql.begin(async (tx) => {
      const rows = await tx`
        update team_members set name = ${clean}, updated_at = now()
        where id = ${memberId} and company_id = ${companyId}
        returning id
      `;
      if (!rows[0]) return null;
      const vs = await tx<{ visit_id: string }[]>`
        select visit_id from job_visit_members where member_id = ${memberId}
      `;
      for (const v of vs) await syncAssigneeText(tx, v.visit_id);
      return vs;
    });
    if (!visits) return { ok: false, message: "Team member not found." };
  } catch {
    return { ok: false, message: "Someone on the team already has that name." };
  }
  refresh();
  return { ok: true };
}

/** Deactivating keeps past assignments and timesheets, like Jobber's deactivated users. */
export async function setTeamMemberActiveAction(memberId: string, active: boolean): Promise<TeamActionResult> {
  const companyId = await companyOrFail();
  if (!companyId) return { ok: false, message: "Company not found." };
  const [target] = await sql<{ role: string }[]>`
    select role from team_members where id = ${memberId} and company_id = ${companyId}
  `;
  if (!target) return { ok: false, message: "Team member not found." };
  if (target.role === "owner") return { ok: false, message: "The owner stays active." };
  if (!canManageAccess((await requireManager()).rank, target.role)) return OWNER_ONLY;
  await sql.begin(async (tx) => {
    await tx`
      update team_members set active = ${active}, updated_at = now()
      where id = ${memberId} and company_id = ${companyId}
    `;
    await syncLogin(tx, memberId);
    if (!active) {
      await tx`
        update time_entries set ended_at = public.clock_out_at(started_at, now()), updated_at = now()
        where member_id = ${memberId} and ended_at is null
      `;
    }
  });
  refresh();
  return { ok: true };
}

/** Jobber member page: personal info, working hours and permissions. */
export async function saveTeamMemberAction(
  memberId: string,
  input: MemberInput,
): Promise<TeamActionResult & { errors?: Record<string, string> }> {
  const companyId = await companyOrFail();
  if (!companyId) return { ok: false, message: "Company not found." };
  const errors = validateMember(input);
  if (Object.keys(errors).length) return { ok: false, errors, message: Object.values(errors)[0] };
  const current = await sql<{ role: string }[]>`
    select role from team_members where id = ${memberId} and company_id = ${companyId}
  `;
  if (!current[0]) return { ok: false, message: "Team member not found." };
  // The owner stays the owner; others switch between Admin and User with "Make administrator".
  const role = current[0].role === "owner" ? "owner" : input.admin ? "admin" : "user";
  if (!(await mayChange(memberId))) return OWNER_ONLY;
  if (role !== current[0].role && (await requireManager()).rank !== "owner") {
    return { ok: false, message: "Only the owner can make or remove administrators." };
  }
  const name = input.name.trim().replace(/\s+/g, " ");
  const rate = parseHourlyRate(input.hourlyRate);
  const hourlyRate = rate.ok ? rate.rate : 0;
  try {
    await sql.begin(async (tx) => {
      await tx`
        update team_members set
          name = ${name},
          email = ${input.email.trim()},
          phone = ${input.phone.trim()},
          street = ${input.street.trim()},
          city = ${input.city.trim()},
          province = ${input.province.trim()},
          postcode = ${input.postcode.trim().toUpperCase()},
          country = ${input.country.trim()},
          role = ${role},
          permission = ${input.permission},
          working_hours = ${sql.json(input.workingHours)},
          hourly_rate = ${hourlyRate},
          updated_at = now()
        where id = ${memberId} and company_id = ${companyId}
      `;
      await syncLogin(tx, memberId);
      const vs = await tx<{ visit_id: string }[]>`select visit_id from job_visit_members where member_id = ${memberId}`;
      for (const v of vs) await syncAssigneeText(tx, v.visit_id);
    });
  } catch {
    return { ok: false, message: "Someone on the team already has that name." };
  }
  refresh();
  revalidatePath(`/equipa/${memberId}`);
  return { ok: true };
}

// ------------------------------------------------------- approvals and payroll

/**
 * Jobber "Approve timesheets": approves every finished entry of the chosen people up to
 * and including `until` (a London day), at most three months past the oldest one waiting.
 */
export async function approveTimesheetsAction(memberIds: string[], until: string): Promise<TeamActionResult & { count?: number }> {
  const companyId = await companyOrFail();
  if (!companyId) return { ok: false, message: "Company not found." };
  if (!isIsoDate(until)) return { ok: false, message: "Choose a date to approve to." };
  if (until > todayLondonInput()) return { ok: false, message: "You can't approve hours in the future." };
  const ids = [...new Set(memberIds)];
  if (ids.length === 0) return { ok: false, message: "Select at least one team member." };
  const oldest = await sql<{ day: string | null }[]>`
    select to_char(min((started_at at time zone 'Europe/London')::date), 'YYYY-MM-DD') as day
    from time_entries
    where company_id = ${companyId} and member_id = any(${ids}::uuid[])
      and ended_at is not null and approved_at is null
  `;
  if (!oldest[0]?.day) return { ok: false, message: "No logged hours awaiting approval." };
  if (until > approvalLimit(oldest[0].day)) {
    return { ok: false, message: "You can approve up to 3 months at a time. Select a shorter date range to continue." };
  }
  const rows = await sql`
    update time_entries set approved_at = now(), updated_at = now()
    where company_id = ${companyId} and member_id = any(${ids}::uuid[])
      and ended_at is not null and approved_at is null
      and (started_at at time zone 'Europe/London')::date <= ${until}::date
    returning id
  `;
  refresh();
  return { ok: true, count: rows.length };
}

/**
 * Jobber "Confirm payroll › Mark Paid": pays one person's finished hours up to `until`
 * (unapproved ones are approved at the same time) and reimburses their expenses to that day.
 */
export async function markPaidAction(memberId: string, until: string): Promise<TeamActionResult> {
  const companyId = await companyOrFail();
  if (!companyId) return { ok: false, message: "Company not found." };
  if (!isIsoDate(until)) return { ok: false, message: "Choose a date to pay to." };
  if (!(await memberExists(companyId, memberId))) return { ok: false, message: "Team member not found." };
  await sql.begin(async (tx) => {
    await tx`
      update time_entries
      set paid_at = now(), approved_at = coalesce(approved_at, now()), updated_at = now()
      where company_id = ${companyId} and member_id = ${memberId}
        and ended_at is not null and paid_at is null
        and (started_at at time zone 'Europe/London')::date <= ${until}::date
    `;
    await tx`
      update expenses set reimbursed_at = now(), updated_at = now()
      where company_id = ${companyId} and member_id = ${memberId}
        and reimbursed_at is null and spent_on <= ${until}::date
    `;
  });
  refresh();
  revalidatePath("/despesas");
  return { ok: true };
}

/** Jobber Timesheets › Settings › Display. */
export async function saveTimesheetSettingsAction(input: {
  durationFormat: DurationFormat;
  weekStartDay: number;
}): Promise<TeamActionResult> {
  const companyId = await companyOrFail();
  if (!companyId) return { ok: false, message: "Company not found." };
  if (input.durationFormat !== "hours_minutes" && input.durationFormat !== "decimal") {
    return { ok: false, message: "Choose a duration format." };
  }
  if (!Number.isInteger(input.weekStartDay) || input.weekStartDay < 0 || input.weekStartDay > 6) {
    return { ok: false, message: "Choose the day your pay period starts." };
  }
  await sql`
    insert into timesheet_settings (company_id, duration_format, week_start_day)
    values (${companyId}, ${input.durationFormat}, ${input.weekStartDay})
    on conflict (company_id) do update
      set duration_format = excluded.duration_format, week_start_day = excluded.week_start_day, updated_at = now()
  `;
  refresh();
  return { ok: true };
}

// ------------------------------------------------------------- dialog data

export type EntryEvent = {
  id: string;
  type: "start" | "stop" | "create" | "update" | "approve" | "paid";
  actor: string;
  at: string;
  changes: Record<string, [unknown, unknown]>;
};

/** "Timesheet history" of one entry, oldest first. */
export async function getEntryHistoryAction(entryId: string): Promise<EntryEvent[]> {
  const companyId = await companyOrFail();
  if (!companyId) return [];
  const rows = await sql<{ id: string; event_type: EntryEvent["type"]; actor: string; performed_at: string; changes: Record<string, [unknown, unknown]> }[]>`
    select id, event_type, actor, performed_at, changes
    from time_entry_events
    where entry_id = ${entryId} and company_id = ${companyId}
    order by performed_at,
             array_position(array['start', 'create', 'stop', 'update', 'approve', 'paid'], event_type),
             id
  `;
  return rows.map((r) => ({
    id: r.id,
    type: r.event_type,
    actor: r.actor,
    at: new Date(r.performed_at).toISOString(),
    changes: r.changes ?? {},
  }));
}

export type JobOption = { id: string; label: string; client: string };

/**
 * Jobber's "Search jobs, assessments, or categories": the person's jobs with a visit
 * that day first, then the other open jobs (most recent first).
 */
export async function getEntryTargetsAction(
  memberId: string | null,
  day: string,
  includeJobId: string | null = null,
): Promise<{ today: JobOption[]; active: JobOption[] }> {
  const companyId = await companyOrFail();
  if (!companyId || !isIsoDate(day)) return { today: [], active: [] };
  const rows = await sql<{ id: string; number: string; title: string; client: string; today: boolean }[]>`
    select j.id, j.number, coalesce(nullif(j.title, ''), 'Job') as title,
           trim(coalesce(c.first_name, '') || ' ' || coalesce(c.last_name, '')) as client,
           exists (
             select 1 from job_visits v
             left join job_visit_members vm on vm.visit_id = v.id
             where v.job_id = j.id and v.visit_date = ${day}::date and v.status <> 'cancelled'
               and (${memberId}::uuid is null or vm.member_id = ${memberId}::uuid)
           ) as today
    from jobs j
    left join clients c on c.id = j.client_id
    where j.company_id = ${companyId}
      and (j.status not in ('done', 'cancelled')
           or j.id = ${includeJobId}::uuid
           or exists (select 1 from job_visits v where v.job_id = j.id and v.visit_date = ${day}::date))
    order by j.created_at desc
    limit 300
  `;
  const option = (r: (typeof rows)[number]) => ({ id: r.id, label: `${r.title} (${jobRef(r.number)})`, client: r.client });
  return { today: rows.filter((r) => r.today).map(option), active: rows.filter((r) => !r.today).map(option) };
}

/** "Select visit": the job's visits, latest first. */
export async function getJobVisitsAction(jobId: string): Promise<{ id: string; label: string; date: string | null }[]> {
  const companyId = await companyOrFail();
  if (!companyId) return [];
  const rows = await sql<{ id: string; visit_date: string | Date | null; start_time: string; title: string; client: string }[]>`
    select v.id, v.visit_date, v.start_time, coalesce(nullif(v.title, ''), nullif(j.title, ''), 'Visit') as title,
           trim(coalesce(c.first_name, '') || ' ' || coalesce(c.last_name, '')) as client
    from job_visits v
    join jobs j on j.id = v.job_id
    left join clients c on c.id = j.client_id
    where v.job_id = ${jobId} and j.company_id = ${companyId} and v.status <> 'cancelled'
    order by v.visit_date desc nulls last, v.start_time desc
  `;
  const fmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return rows.map((r) => {
    const date = toDateInput(r.visit_date) || null;
    const when = date ? `${fmt.format(new Date(`${date}T12:00:00Z`))}${r.start_time ? `, ${r.start_time}` : ""}` : "Unscheduled";
    return { id: r.id, label: `${r.client ? `${r.client} - ` : ""}${r.title} (${when})`, date };
  });
}
