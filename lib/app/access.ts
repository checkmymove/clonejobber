import "server-only";
import { cache } from "react";
import type { Member } from "@/lib/auth/member";
import { sql } from "@/lib/db";
import { isUuid } from "@/lib/funnel/validation";

/**
 * SQL condition on job_visits "v": the visits this person may open. Admins open them all;
 * a collaborator only those assigned to them, or with time they logged.
 */
export function ownVisits(member: Member) {
  return member.role === "admin"
    ? sql``
    : sql`and (
        exists (select 1 from job_visit_members vm where vm.visit_id = v.id and vm.member_id = ${member.memberId})
        or exists (select 1 from time_entries t where t.visit_id = v.id and t.member_id = ${member.memberId})
      )`;
}

export type VisitAccess = { visitId: string; jobId: string; done: boolean };

/** The visit, when this person may open it. Every app action and file starts here. */
export async function findVisit(member: Member, visitId: string): Promise<VisitAccess | null> {
  if (!isUuid(visitId)) return null;
  const [row] = await sql<VisitAccess[]>`
    select v.id as "visitId", v.job_id as "jobId", v.status = 'done' as done
    from job_visits v join jobs j on j.id = v.job_id
    where v.id = ${visitId} and v.status <> 'cancelled' and j.company_id = ${member.companyId}
      ${ownVisits(member)}
    limit 1
  `;
  return row ?? null;
}

/** True when this person may open at least one visit of the job. */
export async function canOpenJob(member: Member, jobId: string): Promise<boolean> {
  if (!isUuid(jobId)) return false;
  if (member.role === "admin") {
    return (await sql`select 1 from jobs where id = ${jobId} and company_id = ${member.companyId}`).length > 0;
  }
  const rows = await sql`
    select 1 from job_visits v join jobs j on j.id = v.job_id
    where v.job_id = ${jobId} and v.status <> 'cancelled' and j.company_id = ${member.companyId}
      ${ownVisits(member)}
    limit 1
  `;
  return rows.length > 0;
}

/** False until migrations 0036 and 0037 run: signature and notes stay hidden, the rest works. */
export const fieldTablesReady = cache(async (): Promise<boolean> => {
  const [row] = await sql<{ ready: boolean }[]>`
    select to_regclass('public.visit_signatures') is not null
       and to_regclass('public.visit_note_photos') is not null as ready
  `;
  return Boolean(row?.ready);
});
