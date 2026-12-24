"use server";

import { redirect } from "next/navigation";
import { isAllowedAdminEmail } from "@/lib/auth/allowlist";
import { openInvite } from "@/lib/auth/invite";
import { createLogin, setLoginPassword, syncLogin } from "@/lib/auth/logins";
import { sql } from "@/lib/db";
import { createSupabaseServer } from "@/lib/supabase/server";

export type InviteState = { message?: string };

const MIN_PASSWORD = 10;

/** The invited person chooses their own password. No session here: the signed link is the permission. */
export async function acceptInvite(token: string, _prev: InviteState, form: FormData): Promise<InviteState> {
  const password = String(form.get("password") ?? "");
  const typed = String(form.get("email") ?? "").trim().toLowerCase();
  if (password.length < MIN_PASSWORD || Buffer.byteLength(password) > 72) {
    return { message: `Use a password with ${MIN_PASSWORD} to 72 characters.` };
  }
  if (password !== String(form.get("again") ?? "")) return { message: "The two passwords are different." };

  const outcome = await sql.begin(async (tx): Promise<{ email: string } | { message: string }> => {
    // Locked, so the same link opened twice cannot be used twice.
    const invite = await openInvite(token, tx as unknown as typeof sql, true);
    if (!invite) return { message: "This link has expired or was already used. Ask for a new one." };
    const { member, login } = invite;
    if (login) {
      await setLoginPassword(tx, login.id, password);
      await syncLogin(tx, member.id);
      return { email: login.email };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed) || typed.length > 200) return { message: "Enter a valid email address." };
    // An address that belongs to somebody else is never taken over.
    const [taken] = await tx`
      select 1 where exists (select 1 from auth.users where lower(email) = ${typed})
        or exists (select 1 from team_members where company_id = ${member.companyId} and id <> ${member.id} and lower(trim(email)) = ${typed})
    `;
    if (taken || isAllowedAdminEmail(typed)) return { message: "That email is already in use. Use another one." };
    await createLogin(tx, member, typed, password);
    if (typed !== member.email) {
      await tx`update team_members set email = ${typed}, updated_at = now() where id = ${member.id}`;
    }
    return { email: typed };
  });
  if ("message" in outcome) return outcome;

  const supabase = await createSupabaseServer();
  const { error } = await supabase.auth.signInWithPassword({ email: outcome.email, password });
  redirect(error ? "/login?next=/app" : "/app");
}
