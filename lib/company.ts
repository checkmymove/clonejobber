import "server-only";
import { sql } from "@/lib/db";

export const COMPANY_SLUG = "moving-london";

// A company's id never changes: keep it for the life of the server instance.
const companyIds = new Map<string, string>();

export async function getCompanyId(
  slug: string = COMPANY_SLUG,
): Promise<string | null> {
  const known = companyIds.get(slug);
  if (known) return known;
  const rows = await sql<{ id: string }[]>`
    select id from companies where slug = ${slug} limit 1
  `;
  const id = rows[0]?.id ?? null;
  if (id) companyIds.set(slug, id);
  return id;
}

export async function getCompanyName(slug: string = COMPANY_SLUG): Promise<string> {
  const rows = await sql<{ name: string }[]>`
    select name from companies where slug = ${slug} limit 1
  `;
  return rows[0]?.name ?? "";
}
