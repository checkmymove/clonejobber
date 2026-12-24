import "server-only";
import { sql } from "@/lib/db";

/** The email each team member signs in with, by member id. Whoever has no login is left out. */
export async function getAppLogins(memberIds: string[]): Promise<Map<string, string>> {
  const rows = await sql<{ id: string; email: string }[]>`
    select raw_app_meta_data ->> 'member_id' as id, email
    from auth.users where raw_app_meta_data ->> 'member_id' = any(${memberIds}::text[])
  `;
  return new Map(rows.map((r) => [r.id, r.email]));
}
