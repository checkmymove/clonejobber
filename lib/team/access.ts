import "server-only";
import { sql } from "@/lib/db";

/** The email a team member signs in to the app with, or null when they have no login. */
export async function getAppLogin(memberId: string): Promise<string | null> {
  const [row] = await sql<{ email: string }[]>`
    select email from auth.users where raw_app_meta_data ->> 'member_id' = ${memberId} limit 1
  `;
  return row?.email ?? null;
}
