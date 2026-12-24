import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { isAllowedAdminEmail } from "@/lib/auth/allowlist";
import { getMember } from "@/lib/auth/member";
import { getAuthUser } from "@/lib/supabase/server";

/** Whoever may use the desktop: the main account, or an owner or admin of the team. */
export const getAdminUser = cache(async () => {
  if (!process.env.ADMIN_EMAIL?.trim()) return null;
  const user = await getAuthUser();
  if (!user) return null;
  return isAllowedAdminEmail(user.email) || (await getMember())?.desktop ? user : null;
});

/** Sends unauthenticated callers to /login. Use before any owner-connection query. */
export async function requireAdmin() {
  const user = await getAdminUser();
  if (!user) redirect("/login");
  return user;
}
