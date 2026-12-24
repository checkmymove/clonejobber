"use server";

import { revalidatePath } from "next/cache";
import type { AppResult } from "@/lib/app/actions";
import { canManageAccess } from "@/lib/auth/access";
import { requireMember } from "@/lib/auth/member";
import { sql } from "@/lib/db";
import { isUuid } from "@/lib/funnel/validation";
import { locationReady } from "@/lib/location/ready";
import { startSharing, stopSharing } from "@/lib/location/share";
import { sniffImageMime } from "@/lib/requests/validation";

const NOT_READY: AppResult = { ok: false, message: "This needs the latest database update." };
const NO_MEMBER: AppResult = { ok: false, message: "Your login isn't linked to a team member." };
const MAX_PHOTO_BYTES = 400_000;

/** Only the person turns their own sharing on or off. */
export async function setSharing(on: boolean): Promise<AppResult> {
  const member = await requireMember();
  if (!member.memberId) return NO_MEMBER;
  if (!(await locationReady())) return NOT_READY;
  await (on ? startSharing(sql, member.memberId) : stopSharing(sql, member.memberId));
  revalidatePath("/app", "layout");
  return { ok: true };
}

/** Whose photo this person may change: their own, or that of whoever they manage. */
async function photoTarget(memberId: string): Promise<string | null> {
  const member = await requireMember();
  if (!isUuid(memberId)) return null;
  if (member.memberId === memberId) return memberId;
  if (member.role !== "admin") return null;
  const [row] = await sql<{ role: string }[]>`
    select role from team_members where id = ${memberId} and company_id = ${member.companyId}
  `;
  return row && canManageAccess(member.rank, row.role) ? memberId : null;
}

function refreshPhotos() {
  revalidatePath("/app", "layout");
  revalidatePath("/equipa", "layout");
}

export async function saveMemberPhoto(form: FormData): Promise<AppResult> {
  const target = await photoTarget(String(form.get("memberId") ?? ""));
  if (!target) return { ok: false, message: "You can't change this photo." };
  if (!(await locationReady())) return NOT_READY;
  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a photo." };
  if (file.size > MAX_PHOTO_BYTES) return { ok: false, message: "This photo is too large." };
  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = sniffImageMime(new Uint8Array(bytes));
  if (!mime) return { ok: false, message: "Use a JPG, PNG or WEBP photo." };
  await sql`
    insert into member_photos (member_id, mime_type, data) values (${target}, ${mime}, ${bytes})
    on conflict (member_id) do update set mime_type = excluded.mime_type, data = excluded.data, updated_at = now()
  `;
  refreshPhotos();
  return { ok: true };
}

export async function removeMemberPhoto(memberId: string): Promise<AppResult> {
  const target = await photoTarget(memberId);
  if (!target) return { ok: false, message: "You can't change this photo." };
  if (!(await locationReady())) return NOT_READY;
  await sql`delete from member_photos where member_id = ${target}`;
  refreshPhotos();
  return { ok: true };
}
