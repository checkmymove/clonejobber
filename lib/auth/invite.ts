import "server-only";
import { checkInvite, inviteMember, makeInvite } from "@/lib/auth/invite-token";
import { findLogin, type Login } from "@/lib/auth/logins";
import { sql } from "@/lib/db";
import { appUrl } from "@/lib/email/config";
import { encryptionKey } from "@/lib/email/token-crypto";

// The password hash changes with every password, which is what makes a link work once.
const stateOf = (login: Login | null) => (login ? `${login.id}:${login.hash}` : "none");

/** Null when the server has no key to sign with. */
export async function inviteLink(memberId: string): Promise<string | null> {
  const key = encryptionKey();
  if (!key) return null;
  return `${appUrl()}/invite/${makeInvite(key, memberId, stateOf(await findLogin(sql, memberId)))}`;
}

export type Invite = {
  member: { id: string; companyId: string; name: string; email: string; company: string };
  /** The login it gives a new password to; null when it creates one. */
  login: Login | null;
};

/** The invite behind a link still good: signed here, in date, unused, for someone active. `db` may be a transaction. */
export async function openInvite(token: string, db: typeof sql = sql, lock = false): Promise<Invite | null> {
  const key = encryptionKey();
  const id = inviteMember(token);
  if (!key || !id) return null;
  const [member] = await db<Invite["member"][]>`
    select m.id, m.company_id as "companyId", m.name, lower(trim(m.email)) as email, co.name as company
    from team_members m join companies co on co.id = m.company_id
    where m.id = ${id} and m.active
    ${lock ? db`for update of m` : db``}
  `;
  if (!member) return null;
  const login = await findLogin(db, id);
  return checkInvite(key, token, stateOf(login)) ? { member, login } : null;
}
