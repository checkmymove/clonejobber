"use server";

import { revalidatePath } from "next/cache";
import { canManageAccess } from "@/lib/auth/access";
import { inviteLink } from "@/lib/auth/invite";
import { requireManager } from "@/lib/auth/member";
import { sql } from "@/lib/db";
import { isUuid } from "@/lib/funnel/validation";

export type AccessResult = { ok: boolean; message: string };

/** The person, when whoever is asking may manage their access. */
async function findManaged(memberId: string): Promise<{ id: string; active: boolean } | string> {
  const actor = await requireManager();
  const [row] = isUuid(memberId)
    ? await sql<{ id: string; active: boolean; role: string }[]>`
        select id, active, role from team_members where id = ${memberId} and company_id = ${actor.companyId}
      `
    : [];
  if (!row) return "Team member not found.";
  return canManageAccess(actor.rank, row.role) ? row : "Only the owner can change an administrator's access.";
}

/** A link for the person to create their login, or to choose a new password on the one they have. */
export async function createInviteAction(memberId: string): Promise<AccessResult & { link?: string }> {
  const member = await findManaged(memberId);
  if (typeof member === "string") return { ok: false, message: member };
  if (!member.active) return { ok: false, message: "Reactivate this person first." };
  const link = await inviteLink(member.id);
  return link ? { ok: true, message: "", link } : { ok: false, message: "Invites are not configured on this server." };
}

export async function removeAppLoginAction(memberId: string): Promise<AccessResult> {
  const member = await findManaged(memberId);
  if (typeof member === "string") return { ok: false, message: member };
  // Only logins created by an invite carry member_id, so the main account cannot match.
  await sql`delete from auth.users where raw_app_meta_data ->> 'member_id' = ${member.id}`;
  revalidatePath(`/equipa/${member.id}`);
  revalidatePath("/app/more/team");
  return { ok: true, message: "App access removed." };
}
