/** App logins of team members (auth.users). Callers check who may do it. */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

export type Login = { id: string; email: string; hash: string };

export async function findLogin(db: Db, memberId: string): Promise<Login | null> {
  const [row] = await db`
    select id, email, coalesce(encrypted_password, '') as hash
    from auth.users where raw_app_meta_data ->> 'member_id' = ${memberId} limit 1
  `;
  return row ?? null;
}

/** Writes on the login whether the person's role opens the desktop. Run it after any change of role or status. */
export async function syncLogin(db: Db, memberId: string): Promise<void> {
  await db`
    update auth.users u
    set raw_app_meta_data = u.raw_app_meta_data || jsonb_build_object('desktop', m.active and m.role in ('owner', 'admin'))
    from team_members m
    where m.id = ${memberId} and u.raw_app_meta_data ->> 'member_id' = m.id::text
  `;
}

export async function setLoginPassword(tx: Db, userId: string, password: string): Promise<void> {
  await tx`
    update auth.users
    set encrypted_password = crypt(${password}, gen_salt('bf', 10)), updated_at = now()
    where id = ${userId}
  `;
  // Phones signed in with the old password have to sign in again.
  await tx`delete from auth.sessions where user_id = ${userId}`;
}

export async function createLogin(
  tx: Db,
  member: { id: string; companyId: string },
  email: string,
  password: string,
): Promise<void> {
  const appMetadata = { provider: "email", providers: ["email"], member_id: member.id, company_id: member.companyId };
  const [user] = await tx`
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
  await syncLogin(tx, member.id);
}
