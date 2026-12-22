"use server";

import { revalidatePath } from "next/cache";
import { requireManager } from "@/lib/auth/member";
import { sql } from "@/lib/db";
import {
  archiveQuote,
  changeInvoiceStatus,
  changeQuoteStatus,
  convertCompletedJobToInvoice,
  isUniqueViolation,
  persistInvoice,
  persistJob,
  persistQuote,
  updateInvoiceLines,
  updateJobLines,
  updateQuoteDocument,
  type ActionResult,
} from "@/lib/funnel/engine";
import { parseGbpToPence, type LineInput } from "@/lib/funnel/money";
import { isUuid, type InvoiceInput, type JobInput, type QuoteInput } from "@/lib/funnel/validation";
import { closeInvoiceWithoutPayment, markInvoiceBadDebt, reopenInvoice, voidInvoice } from "@/lib/invoices/lifecycle";
import { closeJob, reopenJob } from "@/lib/jobs/lifecycle";
import { saveJobVisit, type VisitSaveInput } from "@/lib/jobs/visits";
import { updateRequestStatus } from "@/lib/requests/actions";
import { sniffImageMime } from "@/lib/requests/validation";
import { deliverEmail } from "@/lib/send/deliver";
import { buildSendDraft } from "@/lib/send/drafts";
import type { SendKind } from "@/lib/send/types";
import { syncVisitMembersFromText } from "@/lib/team/sync";

/**
 * Request → quote → job → invoice from the field app. Managers only: requireManager comes
 * first in each. The records are written by the same engine the desktop uses.
 */

const TABLES = { request: "requests", quote: "quotes", job: "jobs", invoice: "invoices", payment: "payments" } as const;

async function owns(companyId: string, kind: keyof typeof TABLES, id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  return (await sql`select 1 from ${sql(TABLES[kind])} where id = ${id} and company_id = ${companyId}`).length > 0;
}

/** The same record shows on many pages, in the app and on the desktop. */
function refresh() {
  revalidatePath("/", "layout");
}

const missing = (what: string): ActionResult => ({ ok: false, message: `${what} not found.` });

/** The first field error, when the engine gave no message of its own. */
function told(result: ActionResult): ActionResult {
  return result.ok ? result : { ...result, message: result.message ?? Object.values(result.errors ?? {})[0] ?? "Could not save." };
}

// --------------------------------------------------------------- request

export async function archiveRequestFromApp(requestId: string, archived: boolean): Promise<ActionResult> {
  const member = await requireManager();
  if (!(await owns(member.companyId, "request", requestId))) return missing("Request");
  const [row] = await sql`select 1 from quotes where request_id = ${requestId} limit 1`;
  const result = await updateRequestStatus(requestId, archived ? "archived" : row ? "quoted" : "new");
  refresh();
  return result;
}

const MAX_PHOTOS_PER_REQUEST = 30;

/** One photo per call, kept with the request and the client as the desktop form does. */
export async function addRequestPhoto(form: FormData): Promise<ActionResult> {
  const member = await requireManager();
  const requestId = String(form.get("requestId") ?? "");
  const file = form.get("photo");
  if (!(await owns(member.companyId, "request", requestId))) return missing("Request");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a photo." };
  if (file.size > 4 * 1024 * 1024) return { ok: false, message: "This photo is too large." };
  const data = Buffer.from(await file.arrayBuffer());
  const mime = sniffImageMime(new Uint8Array(data));
  if (!mime) return { ok: false, message: "Use a JPG, PNG or WEBP photo." };
  const [count] = await sql<{ n: number }[]>`select count(*)::int as n from request_attachments where request_id = ${requestId}`;
  if (count.n >= MAX_PHOTOS_PER_REQUEST) return { ok: false, message: `Up to ${MAX_PHOTOS_PER_REQUEST} photos per request.` };
  const name = file.name.slice(0, 200) || "photo.jpg";
  await sql.begin(async (tx) => {
    await tx`insert into request_attachments (request_id, file_name, mime_type, file_size, data)
             values (${requestId}, ${name}, ${mime}, ${data.length}, ${data})`;
    await tx`insert into client_files (client_id, file_name, mime_type, file_size, data)
             select client_id, ${name}, ${mime}, ${data.length}, ${data} from requests where id = ${requestId}`;
  });
  refresh();
  return { ok: true, id: requestId };
}

// ----------------------------------------------------------------- quote

export async function saveQuoteFromApp(quoteId: string | null, input: QuoteInput): Promise<ActionResult> {
  const member = await requireManager();
  if (quoteId && !(await owns(member.companyId, "quote", quoteId))) return missing("Quote");
  const saved = await sql.begin((tx) =>
    quoteId ? updateQuoteDocument(tx, member.companyId, quoteId, input) : persistQuote(tx, member.companyId, input),
  );
  if (saved.ok) refresh();
  return told(saved);
}

export async function setQuoteStatusFromApp(quoteId: string, status: "approved" | "rejected"): Promise<ActionResult> {
  const member = await requireManager();
  if (status !== "approved" && status !== "rejected") return { ok: false, message: "This status change is not allowed." };
  if (!(await owns(member.companyId, "quote", quoteId))) return missing("Quote");
  const result = await sql.begin((tx) => changeQuoteStatus(tx, quoteId, status));
  if (result.ok) refresh();
  return result;
}

export async function archiveQuoteFromApp(quoteId: string, archived: boolean): Promise<ActionResult> {
  const member = await requireManager();
  if (!(await owns(member.companyId, "quote", quoteId))) return missing("Quote");
  const result = await archiveQuote(sql, quoteId, archived);
  if (result.ok) refresh();
  return result;
}

// ------------------------------------------------------------------- job

export type AppJobVisit = { title: string; date: string; start: string; end: string; memberIds: string[]; instructions: string };

/** A new job, on its own or from a quote, with its visits. A visit without a date is left for later. */
export async function createJobFromApp(
  input: Omit<JobInput, "visits" | "remindInvoice"> & { visits: AppJobVisit[] },
): Promise<ActionResult> {
  const member = await requireManager();
  const existing = async () => {
    const [job] = await sql<{ id: string }[]>`select id from jobs where quote_id = ${input.quoteId ?? null} and company_id = ${member.companyId} limit 1`;
    return job ? { ok: true, id: job.id, alreadyExisted: true } : null;
  };
  let quote: { id: string; requestId: string | null; clientId: string; status: string; archived: boolean } | undefined;
  if (input.quoteId) {
    if (!(await owns(member.companyId, "quote", input.quoteId))) return missing("Quote");
    const done = await existing();
    if (done) return done;
    [quote] = await sql<NonNullable<typeof quote>[]>`
      select id, request_id as "requestId", client_id as "clientId", status, archived_at is not null as archived
      from quotes where id = ${input.quoteId}`;
    if (quote.archived) return { ok: false, message: "Unarchive this quote before converting it to a job." };
    if (quote.status === "rejected" || quote.status === "expired") return { ok: false, message: "This quote cannot become a job." };
  }
  const visits = input.visits.filter((v) => v.date);
  for (const v of visits) {
    if (v.start && v.end && v.end <= v.start) return { ok: false, message: "End time must be after the start time." };
  }
  const ids = [...new Set(visits.flatMap((v) => v.memberIds))].filter(isUuid);
  const people = ids.length
    ? await sql<{ id: string; name: string }[]>`select id, name from team_members where company_id = ${member.companyId} and id = any(${ids}::uuid[])`
    : [];
  const names = new Map(people.map((p) => [p.id, p.name]));
  try {
    const created = await sql.begin((tx) =>
      persistJob(tx, member.companyId, {
        ...input,
        clientId: quote?.clientId ?? input.clientId,
        requestId: quote?.requestId ?? undefined,
        remindInvoice: true,
        visits: visits.map((v) => ({
          title: v.title, date: v.date, later: false, start: v.start, end: v.start ? v.end : "", anytime: !v.start,
          assignee: v.memberIds.map((id) => names.get(id)).filter(Boolean).join(", "), instructions: v.instructions.trim(),
        })),
      }),
    );
    if (created.ok && created.id) {
      await syncVisitMembersFromText(created.id);
      refresh();
    }
    return told(created);
  } catch (error) {
    // Two people converting the same quote at once: both end on the one job.
    const done = isUniqueViolation(error) && input.quoteId ? await existing() : null;
    if (done) return done;
    throw error;
  }
}

export async function saveVisitFromApp(jobId: string, input: VisitSaveInput): Promise<ActionResult> {
  const member = await requireManager();
  const result = await saveJobVisit(member.companyId, jobId, input);
  if (result.ok) refresh();
  return result;
}

export async function setJobOpenFromApp(jobId: string, open: boolean): Promise<ActionResult> {
  const member = await requireManager();
  if (!isUuid(jobId)) return missing("Job");
  const result = await sql.begin((tx) => (open ? reopenJob : closeJob)(tx, member.companyId, jobId));
  if (result.ok) refresh();
  return result;
}

/** The job's invoice: the one it has, or a new draft with the job's items. */
export async function invoiceJobFromApp(jobId: string): Promise<ActionResult> {
  const member = await requireManager();
  if (!(await owns(member.companyId, "job", jobId))) return missing("Job");
  const result = await sql.begin((tx) => convertCompletedJobToInvoice(tx, member.companyId, jobId));
  if (result.ok) refresh();
  return told(result);
}

// --------------------------------------------------------------- invoice

export async function createInvoiceFromApp(input: Pick<InvoiceInput, "clientId" | "subject" | "paymentTerms" | "issuedOn" | "discount" | "tax" | "lines">): Promise<ActionResult> {
  const member = await requireManager();
  const { clientId, subject, paymentTerms, issuedOn, discount, tax, lines } = input;
  const saved = await sql.begin((tx) =>
    persistInvoice(tx, member.companyId, { clientId, subject, paymentTerms, issuedOn, discount, tax, lines, message: "", notes: "" }),
  );
  if (saved.ok) refresh();
  return told(saved);
}

export async function setInvoiceStateFromApp(
  invoiceId: string,
  change: "mark_sent" | "close" | "bad_debt" | "void" | "reopen",
): Promise<ActionResult> {
  const member = await requireManager();
  if (!(await owns(member.companyId, "invoice", invoiceId))) return missing("Invoice");
  const run = {
    mark_sent: (tx: unknown) => changeInvoiceStatus(tx, invoiceId, "sent"),
    close: (tx: unknown) => closeInvoiceWithoutPayment(tx, member.companyId, invoiceId),
    bad_debt: (tx: unknown) => markInvoiceBadDebt(tx, member.companyId, invoiceId),
    void: (tx: unknown) => voidInvoice(tx, member.companyId, invoiceId),
    reopen: (tx: unknown) => reopenInvoice(tx, member.companyId, invoiceId),
  }[change];
  if (!run) return { ok: false, message: "This status change is not allowed." };
  const result = await sql.begin((tx) => run(tx));
  if (result.ok) refresh();
  return result;
}

// ---------------------------------------------------------------- shared

/** Items, discount and VAT of a job or invoice. */
export async function saveLinesFromApp(
  kind: "job" | "invoice",
  id: string,
  lines: LineInput[],
  adjust: { discount: string; tax: string },
): Promise<ActionResult> {
  const member = await requireManager();
  if (kind !== "job" && kind !== "invoice") return missing("Document");
  if (!isUuid(id)) return missing(kind === "job" ? "Job" : "Invoice");
  const discount = parseGbpToPence(adjust.discount);
  const tax = parseGbpToPence(adjust.tax);
  if (discount === null || tax === null) return { ok: false, message: "Check the discount and VAT." };
  const save = kind === "job" ? updateJobLines : updateInvoiceLines;
  const result = await sql.begin((tx) => save(tx, member.companyId, id, lines, { discount, tax }));
  if (result.ok) refresh();
  return told(result);
}

/** Internal notes: never shown to the client. */
export async function saveNotesFromApp(kind: "quote" | "job" | "invoice", id: string, notes: string): Promise<ActionResult> {
  const member = await requireManager();
  if (!["quote", "job", "invoice"].includes(kind) || !(await owns(member.companyId, kind, id))) return missing("Document");
  await sql`update ${sql(TABLES[kind])} set notes = ${notes.trim().slice(0, 10000)}, updated_at = now() where id = ${id}`;
  refresh();
  return { ok: true, id };
}

export async function sendFromApp(
  kind: SendKind,
  id: string,
  email: { to: string; subject: string; message: string; copyToSender: boolean; attachPdf: boolean },
): Promise<ActionResult> {
  const member = await requireManager();
  if (!(kind in TABLES) || !(await owns(member.companyId, kind, id))) return missing("Document");
  const prepared = await buildSendDraft(kind, id);
  if (!prepared.ok) return { ok: false, message: prepared.message };
  const { draft } = prepared;
  const sent = await deliverEmail(draft, email);
  // A job with packing has two confirmations; the second follows once the first went out.
  const second = sent.ok && draft.secondary
    ? await deliverEmail({ ...draft, card: draft.secondary.card }, { ...email, ...draft.secondary.email })
    : null;
  refresh();
  if (second && !second.ok) return { ok: false, message: `The ${draft.secondary?.primaryLabel} email went out, but the ${draft.secondary?.label} one did not: ${second.message}` };
  return sent;
}
