"use server";

import { revalidatePath } from "next/cache";
import { requireManager } from "@/lib/auth/member";
import { sql } from "@/lib/db";
import { isUuid } from "@/lib/funnel/validation";
import { recordPayment } from "@/lib/payments/engine";
import { deliverEmail } from "@/lib/send/deliver";
import { buildSendDraft } from "@/lib/send/drafts";
import type { AppResult } from "@/lib/app/actions";

/** Invoices and payments from the app. Managers only: requireManager comes first in each. */

async function findInvoice(companyId: string, invoiceId: string) {
  if (!isUuid(invoiceId)) return null;
  const [row] = await sql<{ clientId: string; jobId: string | null }[]>`
    select client_id as "clientId", job_id as "jobId" from invoices where id = ${invoiceId} and company_id = ${companyId}
  `;
  return row ?? null;
}

function refresh(invoiceId: string, jobId: string | null) {
  revalidatePath("/app", "layout");
  revalidatePath("/faturas", "layout");
  revalidatePath(`/faturas/${invoiceId}`);
  revalidatePath("/pagamentos", "layout");
  revalidatePath("/clientes", "layout");
  revalidatePath("/");
  if (jobId) revalidatePath(`/servicos/${jobId}`);
}

export async function sendInvoiceFromApp(
  invoiceId: string,
  email: { to: string; subject: string; message: string; copyToSender: boolean; attachPdf: boolean },
): Promise<AppResult> {
  const member = await requireManager();
  const invoice = await findInvoice(member.companyId, invoiceId);
  if (!invoice) return { ok: false, message: "Invoice not found." };
  const prepared = await buildSendDraft("invoice", invoiceId);
  if (!prepared.ok) return { ok: false, message: prepared.message };
  const sent = await deliverEmail(prepared.draft, email);
  refresh(invoiceId, invoice.jobId);
  return sent;
}

export async function recordInvoicePayment(
  invoiceId: string,
  input: { method: string; accountId: string | null; amount: string; paidOn: string; reference: string; details: string },
): Promise<AppResult> {
  const member = await requireManager();
  const invoice = await findInvoice(member.companyId, invoiceId);
  if (!invoice) return { ok: false, message: "Invoice not found." };
  let saved;
  try {
    saved = await sql.begin((tx) =>
      recordPayment(tx, member.companyId, {
        clientId: invoice.clientId,
        kind: "payment",
        method: input.method,
        accountId: input.accountId,
        paidOn: input.paidOn,
        reference: input.reference.slice(0, 200),
        details: input.details.slice(0, 2000),
        allocations: [{ invoiceId, amount: input.amount }],
      }),
    );
  } catch (error) {
    // The method's check constraint, until migration 0038 runs.
    if ((error as { code?: string })?.code === "23514") {
      return { ok: false, message: "Payment Link needs the latest database update." };
    }
    throw error;
  }
  if (!saved.ok) return { ok: false, message: saved.message ?? Object.values(saved.errors ?? {})[0] ?? "Could not save." };
  refresh(invoiceId, invoice.jobId);
  return { ok: true };
}
