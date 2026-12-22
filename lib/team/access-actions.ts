"use server";

import { revalidatePath } from "next/cache";
import { isAllowedAdminEmail } from "@/lib/auth/allowlist";
import { requireAdmin } from "@/lib/auth/session";
import { getCompanyId } from "@/lib/company";
import { sql } from "@/lib/db";
import { isUuid } from "@/lib/funnel/validation";

export type AccessResult = { ok: boolean; message: string };

const MIN_PASSWORD = 10;

async function findMember(memberId: string) {
  if (!isUuid(memberId)) return null;
  const companyId = await getCompanyId();
  if (!companyId) return null;
  const [row] = await sql<{ id: string; company_id: string; email: string; active: boolean }[]>`
    select id, company_id, lower(trim(email)) as email, active
    from team_members where id = ${memberId} and company_id = ${companyId}
  `;
  return row ?? null;
}

/** Creates the member's app login, or sets a new password on the one they have. */
export async function saveAppLoginAction(memberId: string, password: string): Promise<AccessResult> {
  await requireAdmin();
  const member = await findMember(memberId);
  if (!member) return { ok: false, message: "Team member not found." };
  if (!member.active) return { ok: false, message: "Reactivate this person first." };
  if (typeof password !== "string" || password.length < MIN_PASSWORD || password.length > 72) {
    return { ok: false, message: `Use a password with ${MIN_PASSWORD} to 72 characters.` };
  }

  const [current] = await sql<{ id: string; email: string }[]>`
    select id, email from auth.users where raw_app_meta_data ->> 'member_id' = ${member.id} limit 1
  `;
  if (current) {
    await sql`
      update auth.users
      set encrypted_password = crypt(${password}, gen_salt('bf', 10)), updated_at = now()
      where id = ${current.id}
    `;
    // Phones signed in with the old password have to sign in again.
    await sql`delete from auth.sessions where user_id = ${current.id}`;
    revalidatePath(`/equipa/${member.id}`);
    return { ok: true, message: `New password saved for ${current.email}.` };
  }

  const email = member.email;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, message: "Save an email address in Personal info first." };
  }
  if (isAllowedAdminEmail(email)) {
    return { ok: false, message: "This is the account owner. Sign in to the app with your usual password." };
  }
  // An account that already exists is never taken over.
  const [taken] = await sql`select 1 from auth.users where lower(email) = ${email}`;
  if (taken) return { ok: false, message: "That email already has an account. Use another email." };

  await sql.begin(async (tx) => {
    const appMetadata = { provider: "email", providers: ["email"], member_id: member.id, company_id: member.company_id };
    const [user] = await tx<{ id: string }[]>`
      insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
        created_at, updated_at, confirmation_token, recovery_token,
        email_change_token_new, email_change, email_change_token_current,
        reauthentication_token, phone_change_token, email_change_confirm_status,
        is_sso_user, is_anonymous
      ) values (
        '00000000-0000-0000-0000-000000000000', gen_random_uuid(),
        'authenticated', 'authenticated', ${email},
        crypt(${password}, gen_salt('bf', 10)),
        now(), ${tx.json(appMetadata)}, '{}'::jsonb,
        now(), now(), '', '', '', '', '', '', '', 0, false, false
      )
      returning id
    `;
    await tx`
      insert into auth.identities (
        id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
      ) values (
        gen_random_uuid(), ${user.id}, ${tx.json({ sub: user.id, email })},
        'email', ${user.id}, now(), now(), now()
      )
    `;
  });
  revalidatePath(`/equipa/${member.id}`);
  return { ok: true, message: `Login created. They sign in with ${email}.` };
}

export async function removeAppLoginAction(memberId: string): Promise<AccessResult> {
  await requireAdmin();
  const member = await findMember(memberId);
  if (!member) return { ok: false, message: "Team member not found." };
  // Only logins this screen created carry member_id, so the owner account cannot match.
  await sql`delete from auth.users where raw_app_meta_data ->> 'member_id' = ${member.id}`;
  revalidatePath(`/equipa/${member.id}`);
  return { ok: true, message: "App access removed." };
}
