"use server";

import { revalidatePath } from "next/cache";
import { requireManager } from "@/lib/auth/member";
import { sql } from "@/lib/db";
import { isUuid } from "@/lib/funnel/validation";
import { recordPayment, type PaymentInput } from "@/lib/payments/engine";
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

type PaymentForm = { method: string; accountId: string | null; amount: string; paidOn: string; reference: string; details: string };

async function record(companyId: string, clientId: string, input: PaymentForm, target: Pick<PaymentInput, "kind" | "quoteId" | "allocations" | "amount">): Promise<AppResult> {
  try {
    const saved = await sql.begin((tx) =>
      recordPayment(tx, companyId, {
        clientId,
        method: input.method,
        accountId: input.accountId,
        paidOn: input.paidOn,
        reference: input.reference.slice(0, 200),
        details: input.details.slice(0, 2000),
        ...target,
      }),
    );
    return saved.ok ? { ok: true } : { ok: false, message: saved.message ?? Object.values(saved.errors ?? {})[0] ?? "Could not save." };
  } catch (error) {
    // The method's check constraint, until migration 0038 runs.
    if ((error as { code?: string })?.code === "23514") {
      return { ok: false, message: "Payment Link needs the latest database update." };
    }
    throw error;
  }
}

export async function recordInvoicePayment(invoiceId: string, input: PaymentForm): Promise<AppResult> {
  const member = await requireManager();
  const invoice = await findInvoice(member.companyId, invoiceId);
  if (!invoice) return { ok: false, message: "Invoice not found." };
  const saved = await record(member.companyId, invoice.clientId, input, { kind: "payment", allocations: [{ invoiceId, amount: input.amount }] });
  if (saved.ok) refresh(invoiceId, invoice.jobId);
  return saved;
}

/** Deposit taken on a quote: it comes off the invoice when there is one. */
export async function recordQuoteDeposit(quoteId: string, input: PaymentForm): Promise<AppResult> {
  const member = await requireManager();
  const [quote] = isUuid(quoteId)
    ? await sql<{ clientId: string }[]>`select client_id as "clientId" from quotes where id = ${quoteId} and company_id = ${member.companyId}`
    : [];
  if (!quote) return { ok: false, message: "Quote not found." };
  const saved = await record(member.companyId, quote.clientId, input, { kind: "deposit", quoteId, amount: input.amount, allocations: [] });
  if (saved.ok) revalidatePath("/", "layout");
  return saved;
}
