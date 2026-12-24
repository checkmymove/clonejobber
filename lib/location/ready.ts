import "server-only";
import { cache } from "react";
import { sql } from "@/lib/db";
import { photoUrl } from "@/lib/location/share";

/** False until migration 0039 runs: photos and location stay hidden, the rest works. */
export const locationReady = cache(async (): Promise<boolean> => {
  const [row] = await sql<{ ready: boolean }[]>`
    select to_regclass('public.member_photos') is not null
       and to_regclass('public.member_locations') is not null as ready
  `;
  return Boolean(row?.ready);
});

/** Photo address of each person who has one. */
export const getMemberPhotos = cache(async (companySlug: string): Promise<Record<string, string>> => {
  if (!(await locationReady())) return {};
  const rows = await sql<{ id: string; at: Date }[]>`
    select p.member_id as id, p.updated_at as at
    from member_photos p join team_members m on m.id = p.member_id join companies co on co.id = m.company_id
    where co.slug = ${companySlug}
  `;
  return Object.fromEntries(rows.map((r) => [r.id, photoUrl(r.id, r.at)]));
});
