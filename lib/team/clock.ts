/** Clock in and out, shared by the desktop and the field app. Callers check who may do it. */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

/** Keeps job_visits.assignee (read by Schedule) in step with the assignment table. */
export async function syncAssigneeText(tx: Db, visitId: string): Promise<void> {
  await tx`
    update job_visits v
    set assignee = coalesce((
      select string_agg(m.name, ', ' order by m.sort, m.name)
      from job_visit_members vm join team_members m on m.id = vm.member_id
      where vm.visit_id = v.id
    ), '')
    where v.id = ${visitId}
  `;
}

/** Stops the person's running clock, if any, and returns the job it was on. */
export async function stopClock(
  tx: Db,
  companyId: string,
  memberId: string,
): Promise<{ jobId: string | null } | null> {
  const rows = await tx`
    update time_entries set ended_at = public.clock_out_at(started_at, now()), updated_at = now()
    where member_id = ${memberId} and company_id = ${companyId} and ended_at is null
    returning job_id
  `;
  return rows[0] ? { jobId: rows[0].job_id } : null;
}

/** Starts a clock on a visit, a job or a category. One already running stops first. */
export async function startClock(
  tx: Db,
  input: { companyId: string; memberId: string; jobId: string | null; visitId: string | null; category?: string },
): Promise<void> {
  await stopClock(tx, input.companyId, input.memberId);
  // The rate is kept on the entry so a later raise does not change what was earned.
  await tx`
    insert into time_entries (company_id, member_id, job_id, visit_id, category, started_at, hourly_rate)
    select ${input.companyId}, ${input.memberId}, ${input.jobId}, ${input.visitId},
           ${input.category ?? "general"}, now(), nullif(m.hourly_rate, 0)
    from team_members m where m.id = ${input.memberId}
  `;
  if (!input.visitId) return;
  // Working on a visit means being on it.
  await tx`
    insert into job_visit_members (visit_id, member_id) values (${input.visitId}, ${input.memberId})
    on conflict do nothing
  `;
  await syncAssigneeText(tx, input.visitId);
}
