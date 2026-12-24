import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { isAllowedAdminEmail } from "@/lib/auth/allowlist";
import { appRoleFor, memberIdFromMetadata, type AppRole, type TeamRank } from "@/lib/auth/access";
import { COMPANY_SLUG } from "@/lib/company";
import { sql } from "@/lib/db";
import { getAuthUser } from "@/lib/supabase/server";

export type Member = {
  userId: string;
  email: string;
  companyId: string;
  companySlug: string;
  companyName: string;
  /** Null only for the account owner when no team member has their email. */
  memberId: string | null;
  name: string;
  role: AppRole;
  /** Decides whose access they may change; the main account counts as the owner. */
  rank: TeamRank;
  /** Also opens the desktop dashboard: the main account, the owner and the admins. */
  desktop: boolean;
  /** The ADMIN_EMAIL account, which belongs to the company and not to a person. */
  main: boolean;
};

type Row = { id: string | null; name: string | null; role: string | null; company_id: string; slug: string; company: string };

/**
 * The signed-in person, for the app. Read from the database on every request, so
 * deactivating a team member or removing their access takes effect at once.
 */
export const getMember = cache(async (): Promise<Member | null> => {
  const user = await getAuthUser();
  if (!user?.email) return null;
  const email = user.email.toLowerCase();

  if (isAllowedAdminEmail(email)) {
    const [row] = await sql<Row[]>`
      select m.id, m.name, m.role, co.id as company_id, co.slug, co.name as company
      from companies co
      left join team_members m on m.company_id = co.id and m.active and lower(m.email) = ${email}
      where co.slug = ${COMPANY_SLUG}
      limit 1
    `;
    if (!row) return null;
    return {
      userId: user.id, email, companyId: row.company_id, companySlug: row.slug, companyName: row.company,
      memberId: row.id, name: row.name ?? "Administrator", role: "admin", rank: "owner", desktop: true, main: true,
    };
  }

  const memberId = memberIdFromMetadata(user.app_metadata);
  if (!memberId) return null;
  const [row] = await sql<Row[]>`
    select m.id, m.name, m.role, co.id as company_id, co.slug, co.name as company
    from team_members m
    join companies co on co.id = m.company_id
    where m.id = ${memberId} and m.active
    limit 1
  `;
  if (!row?.id) return null;
  const role = appRoleFor(row.role ?? "user");
  const rank: TeamRank = row.role === "owner" || row.role === "admin" ? row.role : "user";
  return {
    userId: user.id, email, companyId: row.company_id, companySlug: row.slug, companyName: row.company,
    memberId: row.id, name: row.name ?? email, role, rank, desktop: role === "admin", main: false,
  };
});

/** Use before any query in /app. */
export async function requireMember(): Promise<Member> {
  const member = await getMember();
  if (!member) redirect("/login?error=access");
  return member;
}

/** Owners and admins only: invoices, payments, search and everything else with money in it. */
export async function requireManager(): Promise<Member> {
  const member = await requireMember();
  if (member.role !== "admin") redirect("/app");
  return member;
}
