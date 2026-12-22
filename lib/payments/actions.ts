"use server";

import { requireAdmin } from "@/lib/auth/session";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { getCompanyId } from "@/lib/company";
import {
  deletePayment,
  recordPayment,
  updatePaymentDetails,
  type PaymentInput,
  type PaymentResult,
} from "@/lib/payments/engine";
import { buildSendDraft } from "@/lib/send/drafts";
import type { SendDraft } from "@/lib/send/types";

function refresh(paymentId?: string) {
  revalidatePath("/pagamentos", "layout");
  if (paymentId) revalidatePath(`/pagamentos/${paymentId}`);
  revalidatePath("/faturas", "layout");
  revalidatePath("/servicos", "layout");
  revalidatePath("/clientes", "layout");
  revalidatePath("/agenda");
  revalidatePath("/");
}

/** Only internal paths are allowed as the page to return to after saving. */
function safeReturn(path: string | undefined): string | null {
  if (!path || !path.startsWith("/") || path.startsWith("//")) return null;
  return path;
}

async function savePayment(input: PaymentInput): Promise<PaymentResult> {
  await requireAdmin();
  const companyId = await getCompanyId();
  if (!companyId) return { ok: false, message: "Company not found." };

  let saved: PaymentResult;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    saved = await sql.begin((tx: any) => recordPayment(tx, companyId, input));
  } catch (error) {
    // The method's check constraint, until migration 0038 runs.
    if (input.method === "payment_link" && (error as { code?: string })?.code === "23514") {
      return { ok: false, message: "Payment link needs the latest database update." };
    }
    throw error;
  }
  if (saved.ok && saved.id) refresh(saved.id);
  return saved;
}

export async function createPayment(
  input: PaymentInput,
  options: { returnTo?: string } = {},
): Promise<PaymentResult> {
  const saved = await savePayment(input);
  if (!saved.ok || !saved.id) return saved;
  redirect(safeReturn(options.returnTo) ?? `/pagamentos/${saved.id}`);
}

/** Save button "Send email & text": saves the payment, then opens the send dialog with the receipt. */
export async function createPaymentAndPrepareSend(
  input: PaymentInput,
  options: { returnTo?: string } = {},
): Promise<PaymentResult & { draft?: SendDraft; doneHref?: string }> {
  const saved = await savePayment(input);
  if (!saved.ok || !saved.id) return saved;
  const prepared = await buildSendDraft("payment", saved.id);
  if (!prepared.ok) return { ok: false, id: saved.id, message: prepared.message };
  return {
    ok: true,
    id: saved.id,
    draft: prepared.draft,
    doneHref: safeReturn(options.returnTo) ?? `/pagamentos/${saved.id}`,
  };
}

export async function updatePayment(
  paymentId: string,
  input: { method: string; accountId?: string | null; paidOn: string; reference: string; details: string },
): Promise<PaymentResult> {
  await requireAdmin();
  const companyId = await getCompanyId();
  if (!companyId) return { ok: false, message: "Company not found." };
  const result = await updatePaymentDetails(sql, companyId, paymentId, input);
  if (result.ok) refresh(paymentId);
  return result;
}

export async function removePayment(paymentId: string): Promise<PaymentResult> {
  await requireAdmin();
  const companyId = await getCompanyId();
  if (!companyId) return { ok: false, message: "Company not found." };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const result = await sql.begin((tx: any) => deletePayment(tx, companyId, paymentId));
  if (!result.ok) return result;
  refresh(paymentId);
  redirect("/pagamentos");
}
