/** Completing a visit, shared by the desktop and the field app. Run inside a transaction. */
import { convertCompletedJobToInvoice } from "../funnel/engine";
import { closeJob, setVisitDone } from "./lifecycle";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

/**
 * done: closes the job once no visit is left open. invoice: the same, and creates its
 * invoice. close: closes it now, finishing any other open visits. keep: only this visit,
 * the job stays open (Action Required) for the office, as when Jobber's crew completes one.
 */
export type CompleteMode = "done" | "invoice" | "close" | "keep";

/** Thrown to roll the whole completion back; its message is for the person. */
export class CompletionAborted extends Error {}

export async function completeVisit(
  tx: Db,
  companyId: string,
  visitId: string,
  mode: CompleteMode,
): Promise<{ jobId: string; invoiceId?: string; jobClosed: boolean }> {
  const done = await setVisitDone(tx, companyId, visitId, true);
  if (!done.ok || !done.id) throw new CompletionAborted(done.message ?? "Visit not found.");
  const jobId = done.id;

  await tx`
    update time_entries set ended_at = public.clock_out_at(started_at, now()), updated_at = now()
    where visit_id = ${visitId} and company_id = ${companyId} and ended_at is null
  `;

  let invoiceId: string | undefined;
  if (mode === "invoice") {
    const invoice = await convertCompletedJobToInvoice(tx, companyId, jobId);
    if (!invoice.ok || !invoice.id) {
      const reason = invoice.message ?? Object.values(invoice.errors ?? {})[0] ?? "Could not create the invoice.";
      throw new CompletionAborted(reason);
    }
    invoiceId = invoice.id;
  }

  const open = await tx`
    select count(*)::int as n from job_visits where job_id = ${jobId} and status = 'scheduled'
  `;
  const jobClosed = mode === "close" || (mode !== "keep" && open[0].n === 0);
  if (jobClosed) {
    await tx`
      update time_entries set ended_at = public.clock_out_at(started_at, now()), updated_at = now()
      where job_id = ${jobId} and company_id = ${companyId} and ended_at is null
    `;
    const closed = await closeJob(tx, companyId, jobId);
    if (!closed.ok) throw new CompletionAborted(closed.message ?? "Could not close the job.");
  }
  return { jobId, invoiceId, jobClosed };
}
