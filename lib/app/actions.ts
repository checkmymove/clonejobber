"use server";

import { revalidatePath } from "next/cache";
import { fieldTablesReady, findVisit, type VisitAccess } from "@/lib/app/access";
import { CHECKLIST_STATEMENT, type CompleteChoice } from "@/lib/app/checklist";
import { removePhotos, storePhoto } from "@/lib/app/photos";
import { requireMember, type Member } from "@/lib/auth/member";
import { sql } from "@/lib/db";
import { validateExpense, type ExpenseInput } from "@/lib/expenses/constants";
import { isUuid } from "@/lib/funnel/validation";
import { CompletionAborted, completeVisit, type CompleteMode } from "@/lib/jobs/complete";
import { saveJobVisit } from "@/lib/jobs/visits";
import { sniffImageMime } from "@/lib/requests/validation";
import { startClock, stopClock } from "@/lib/team/clock";

/**
 * What the crew does in the field. Every action finds out who is asking from the session
 * and, through findVisit, that the visit is theirs: ids from the phone are never trusted.
 */
export type AppResult = { ok: boolean; message?: string };

const NOT_FOUND: AppResult = { ok: false, message: "Visit not found." };
const NO_MEMBER: AppResult = {
  ok: false,
  message: "Your login isn't linked to a team member. Add your email to your own record in Team.",
};
const NOT_READY: AppResult = { ok: false, message: "This needs the latest database update." };
const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const MAX_SIGNATURE_BYTES = 600 * 1024;
const MAX_PHOTOS_PER_NOTE = 50;

function refresh(jobId?: string | null) {
  revalidatePath("/app", "layout");
  revalidatePath("/");
  revalidatePath("/agenda");
  revalidatePath("/horas", "layout");
  revalidatePath("/servicos");
  if (jobId) revalidatePath(`/servicos/${jobId}`);
}

// ----------------------------------------------------------------- timer

export async function startVisitTimer(visitId: string): Promise<AppResult> {
  const member = await requireMember();
  const memberId = member.memberId;
  if (!memberId) return NO_MEMBER;
  const visit = await findVisit(member, visitId);
  if (!visit) return NOT_FOUND;
  await sql.begin((tx) => startClock(tx, { companyId: member.companyId, memberId, jobId: visit.jobId, visitId }));
  refresh(visit.jobId);
  return { ok: true };
}

/** Timesheet › Track Time › General. */
export async function startGeneralTimer(): Promise<AppResult> {
  const member = await requireMember();
  const memberId = member.memberId;
  if (!memberId) return NO_MEMBER;
  await sql.begin((tx) => startClock(tx, { companyId: member.companyId, memberId, jobId: null, visitId: null }));
  refresh();
  return { ok: true };
}

export async function stopTimer(): Promise<AppResult> {
  const member = await requireMember();
  if (!member.memberId) return NO_MEMBER;
  const stopped = await stopClock(sql, member.companyId, member.memberId);
  refresh(stopped?.jobId);
  return { ok: true };
}

/** A manager starts the clock of the people working on the visit. One already running on it goes on. */
export async function startCrewTimer(visitId: string, memberIds: string[]): Promise<AppResult> {
  const member = await requireMember();
  if (member.role !== "admin") return NOT_FOUND;
  const visit = await findVisit(member, visitId);
  if (!visit) return NOT_FOUND;
  if (visit.done) return { ok: false, message: "This visit is already complete." };
  const ids = Array.isArray(memberIds) ? [...new Set(memberIds.filter(isUuid))] : [];
  if (!ids.length) return { ok: false, message: "Choose who is starting." };
  await sql.begin(async (tx) => {
    const people = await tx<{ id: string }[]>`
      select m.id from team_members m
      where m.id = any(${ids}::uuid[]) and m.company_id = ${member.companyId} and m.active
        and not exists (select 1 from time_entries t where t.member_id = m.id and t.visit_id = ${visitId} and t.ended_at is null)
      order by m.id
    `;
    for (const p of people) {
      await startClock(tx, { companyId: member.companyId, memberId: p.id, jobId: visit.jobId, visitId });
    }
  });
  refresh(visit.jobId);
  return { ok: true };
}

/** A manager stops the clocks these people have running on the visit. */
export async function stopCrewTimer(visitId: string, memberIds: string[]): Promise<AppResult> {
  const member = await requireMember();
  if (member.role !== "admin") return NOT_FOUND;
  const visit = await findVisit(member, visitId);
  if (!visit) return NOT_FOUND;
  const ids = Array.isArray(memberIds) ? memberIds.filter(isUuid) : [];
  await sql.begin(async (tx) => {
    const running = await tx<{ member_id: string }[]>`
      select member_id from time_entries where visit_id = ${visitId} and member_id = any(${ids}::uuid[]) and ended_at is null
    `;
    for (const r of running) await stopClock(tx, member.companyId, r.member_id);
  });
  refresh(visit.jobId);
  return { ok: true };
}

// ------------------------------------------------- checklist and completion

/** The customer's signature, as a PNG data URL drawn on the phone. */
export async function saveSignature(visitId: string, dataUrl: string): Promise<AppResult> {
  const member = await requireMember();
  if (!(await fieldTablesReady())) return NOT_READY;
  const visit = await findVisit(member, visitId);
  if (!visit) return NOT_FOUND;
  const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  const image = match ? Buffer.from(match[1], "base64") : null;
  if (!image || image.length > MAX_SIGNATURE_BYTES || sniffImageMime(new Uint8Array(image)) !== "image/png") {
    return { ok: false, message: "The signature could not be read. Clear it and sign again." };
  }
  // A signature on a finished visit is a record: it is never replaced.
  const saved = await sql`
    insert into visit_signatures (company_id, job_id, visit_id, image, statement, collected_by, collected_by_name)
    values (${member.companyId}, ${visit.jobId}, ${visitId}, ${image}, ${CHECKLIST_STATEMENT},
            ${member.memberId}, ${member.name})
    on conflict (visit_id) do update set
      image = excluded.image, statement = excluded.statement, skip_reason = '',
      collected_by = excluded.collected_by, collected_by_name = excluded.collected_by_name, collected_at = now()
    where visit_signatures.image is null or not ${visit.done}
    returning id
  `;
  if (!saved[0]) return { ok: false, message: "This visit is complete and already signed." };
  refresh(visit.jobId);
  return { ok: true };
}

export type CompleteInput = {
  /** Why the customer did not sign; required when there is no signature. */
  skipReason?: string;
  /** Managers, on the job's last open visit. */
  choice?: CompleteChoice;
  newVisit?: { date: string; start: string; end: string; memberIds: string[] };
};

const MODES: Record<CompleteChoice, CompleteMode> = {
  invoice_now: "invoice",
  invoice_later: "close",
  new_visit: "keep",
  keep: "keep",
};

export async function completeVisitFromApp(
  visitId: string,
  input: CompleteInput,
): Promise<AppResult & { invoiceId?: string }> {
  const member = await requireMember();
  const visit = await findVisit(member, visitId);
  if (!visit) return NOT_FOUND;
  if (visit.done) return { ok: false, message: "This visit is already complete." };

  // The crew only completes its visit: the job stays open for the office.
  const choice: CompleteChoice = member.role === "admin" ? input.choice ?? "keep" : "keep";
  if (!Object.hasOwn(MODES, choice)) return { ok: false, message: "Choose what happens to the job." };

  const reason = (input.skipReason ?? "").trim().slice(0, 500);
  const ready = await fieldTablesReady();
  if (ready && !reason) {
    const signed = await sql`select 1 from visit_signatures where visit_id = ${visitId} and image is not null`;
    if (!signed[0]) return { ok: false, message: "Collect the signature, or say why it is missing." };
  }
  if (choice === "new_visit") {
    if (!input.newVisit) return { ok: false, message: "Choose a date." };
    const added = await saveJobVisit(member.companyId, visit.jobId, { visitId: null, ...input.newVisit });
    if (!added.ok) return added;
  }

  try {
    const outcome = await sql.begin(async (tx) => {
      const [row] = await tx`select status from job_visits where id = ${visitId} for update`;
      if (row?.status !== "scheduled") throw new CompletionAborted("This visit is already complete.");
      if (ready && reason) {
        await tx`
          insert into visit_signatures (company_id, job_id, visit_id, skip_reason, collected_by, collected_by_name)
          values (${member.companyId}, ${visit.jobId}, ${visitId}, ${reason}, ${member.memberId}, ${member.name})
          on conflict (visit_id) do nothing
        `;
      }
      const done = await completeVisit(tx, member.companyId, visitId, MODES[choice]);
      if (choice === "invoice_later") {
        await tx`update jobs set remind_invoice = true, updated_at = now() where id = ${visit.jobId}`;
      }
      return done;
    });
    refresh(visit.jobId);
    if (outcome.invoiceId) revalidatePath("/faturas");
    return { ok: true, invoiceId: outcome.invoiceId };
  } catch (error) {
    if (error instanceof CompletionAborted) return { ok: false, message: error.message };
    throw error;
  }
}

// ----------------------------------------------------------------- notes

/** The note, when this person may change it: its author, or a manager. */
async function editableNote(member: Member, noteId: string): Promise<{ jobId: string } | null> {
  if (!isUuid(noteId) || !(await fieldTablesReady())) return null;
  const [row] = await sql<{ jobId: string }[]>`
    select job_id as "jobId" from visit_notes
    where id = ${noteId} and company_id = ${member.companyId}
      and (${member.role === "admin"} or member_id = ${member.memberId})
  `;
  return row ?? null;
}

/**
 * Saves the text and returns the note's id; its photos follow one by one, so a weak signal
 * never loses what was written.
 */
export async function saveNote(
  visitId: string,
  noteId: string | null,
  content: string,
): Promise<AppResult & { noteId?: string }> {
  const member = await requireMember();
  if (!(await fieldTablesReady())) return NOT_READY;
  const visit: VisitAccess | null = await findVisit(member, visitId);
  if (!visit) return NOT_FOUND;
  const text = content.trim();
  if (text.length > 5000) return { ok: false, message: "The note is too long." };
  if (noteId) {
    if (!(await editableNote(member, noteId))) return { ok: false, message: "Note not found." };
    await sql`update visit_notes set content = ${text}, updated_at = now()
              where id = ${noteId} and content <> ${text}`;
    refresh(visit.jobId);
    return { ok: true, noteId };
  }
  const [row] = await sql<{ id: string }[]>`
    insert into visit_notes (company_id, job_id, visit_id, member_id, author_name, content)
    values (${member.companyId}, ${visit.jobId}, ${visitId}, ${member.memberId}, ${member.name}, ${text})
    returning id
  `;
  refresh(visit.jobId);
  return { ok: true, noteId: row.id };
}

export async function addNotePhoto(form: FormData): Promise<AppResult> {
  const member = await requireMember();
  const noteId = String(form.get("noteId") ?? "");
  const file = form.get("photo");
  const note = await editableNote(member, noteId);
  if (!note) return { ok: false, message: "Note not found." };
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a photo." };
  if (file.size > MAX_PHOTO_BYTES) return { ok: false, message: "This photo is too large." };
  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = sniffImageMime(new Uint8Array(bytes));
  if (!mime) return { ok: false, message: "Use a JPG, PNG or WEBP photo." };
  const [count] = await sql<{ n: number }[]>`select count(*)::int as n from visit_note_photos where note_id = ${noteId}`;
  if (count.n >= MAX_PHOTOS_PER_NOTE) return { ok: false, message: `Up to ${MAX_PHOTOS_PER_NOTE} photos per note.` };

  const id = crypto.randomUUID();
  const path = await storePhoto(`${member.companyId}/${note.jobId}/${id}.${mime.split("/")[1]}`, bytes, mime);
  await sql`
    insert into visit_note_photos (id, note_id, file_name, mime_type, file_size, storage_path, data)
    values (${id}, ${noteId}, ${file.name.slice(0, 200) || "photo.jpg"}, ${mime}, ${bytes.length}, ${path},
            ${path ? null : bytes})
  `;
  refresh(note.jobId);
  return { ok: true };
}

export async function deleteNote(noteId: string): Promise<AppResult> {
  const member = await requireMember();
  const note = await editableNote(member, noteId);
  if (!note) return { ok: false, message: "Note not found." };
  const photos = await sql<{ path: string }[]>`
    select storage_path as path from visit_note_photos where note_id = ${noteId} and storage_path is not null
  `;
  await sql`delete from visit_notes where id = ${noteId}`;
  await removePhotos(photos.map((p) => p.path));
  refresh(note.jobId);
  return { ok: true };
}

// -------------------------------------------------------------- expenses

/** An expense from the street. A collaborator's is always their own, to be reimbursed. */
export async function addExpenseFromApp(
  input: Pick<ExpenseInput, "spentOn" | "category" | "description" | "vendor" | "amount" | "paymentMethod"> & {
    visitId: string;
    /** Managers: false when the business paid it. */
    outOfPocket: boolean;
  },
): Promise<AppResult & { errors?: Record<string, string> }> {
  const member = await requireMember();
  const own = member.role !== "admin" || input.outOfPocket;
  if (own && !member.memberId) return NO_MEMBER;
  const visit = input.visitId ? await findVisit(member, input.visitId) : null;
  if (input.visitId && !visit) return NOT_FOUND;
  const parsed = validateExpense({ ...input, jobId: visit?.jobId ?? "", memberId: own ? member.memberId ?? "" : "", fixed: false });
  if (!parsed.ok) return { ok: false, errors: parsed.errors, message: Object.values(parsed.errors)[0] };
  const e = parsed.value;
  await sql`
    insert into expenses (company_id, spent_on, category, description, vendor, amount, payment_method, job_id, fixed, member_id)
    values (${member.companyId}, ${e.spentOn}, ${e.category}, ${e.description}, ${e.vendor}, ${e.amount},
            ${e.paymentMethod}, ${e.jobId}, false, ${e.memberId ?? null})
  `;
  refresh(e.jobId);
  revalidatePath("/despesas");
  return { ok: true };
}
