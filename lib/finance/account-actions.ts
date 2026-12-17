"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { getCompanyId } from "@/lib/company";
import { sql } from "@/lib/db";
import { isAccountMethod } from "@/lib/payments/constants";
import { isMissingFinanceSchema } from "./accounts";

export type AccountActionResult = { ok: boolean; message?: string };

const MISSING = "Payment methods need the latest database update. Run npm run migrate first.";

function refresh() {
  revalidatePath("/pagamentos", "layout");
  revalidatePath("/faturas", "layout");
}

function clean(input: { name: string; provider: string }): { name: string; provider: string } | string {
  const name = input.name.trim().replace(/\s+/g, " ");
  const provider = input.provider.trim().replace(/\s+/g, " ");
  if (!name) return "Enter the account name";
  if (name.length > 80) return "The name is too long";
  if (provider.length > 60) return "The provider is too long";
  return { name, provider };
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "23505";
}

async function companyOrNull(): Promise<string | null> {
  await requireAdmin();
  return getCompanyId();
}

/** Adds a bank account (bank transfer) or a card account (card terminal). */
export async function addPaymentAccount(input: {
  method: string;
  name: string;
  provider: string;
}): Promise<AccountActionResult> {
  const companyId = await companyOrNull();
  if (!companyId) return { ok: false, message: "Company not found." };
  if (!isAccountMethod(input.method)) return { ok: false, message: "Only bank transfer and card have accounts." };
  const value = clean(input);
  if (typeof value === "string") return { ok: false, message: value };
  try {
    await sql`
      insert into payment_accounts (company_id, method, name, provider, sort)
      values (${companyId}, ${input.method}, ${value.name}, ${value.provider},
              coalesce((select max(sort) + 1 from payment_accounts
                        where company_id = ${companyId} and method = ${input.method}), 1))
    `;
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, message: `There is already an account called ${value.name}.` };
    if (isMissingFinanceSchema(error)) return { ok: false, message: MISSING };
    throw error;
  }
  refresh();
  return { ok: true };
}

export async function renamePaymentAccount(
  id: string,
  input: { name: string; provider: string },
): Promise<AccountActionResult> {
  const companyId = await companyOrNull();
  if (!companyId) return { ok: false, message: "Company not found." };
  const value = clean(input);
  if (typeof value === "string") return { ok: false, message: value };
  try {
    const rows = await sql`
      update payment_accounts set name = ${value.name}, provider = ${value.provider}, updated_at = now()
      where id = ${id} and company_id = ${companyId}
      returning id
    `;
    if (!rows[0]) return { ok: false, message: "Account not found." };
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, message: `There is already an account called ${value.name}.` };
    if (isMissingFinanceSchema(error)) return { ok: false, message: MISSING };
    throw error;
  }
  refresh();
  return { ok: true };
}

/** Archived accounts leave the payment forms but keep their payments and totals. */
export async function setPaymentAccountActive(id: string, active: boolean): Promise<AccountActionResult> {
  const companyId = await companyOrNull();
  if (!companyId) return { ok: false, message: "Company not found." };
  const rows = await sql`
    update payment_accounts set active = ${active}, updated_at = now()
    where id = ${id} and company_id = ${companyId}
    returning id
  `;
  if (!rows[0]) return { ok: false, message: "Account not found." };
  refresh();
  return { ok: true };
}

/** Deletes an account no payment uses; one in use can only be archived. */
export async function deletePaymentAccount(id: string): Promise<AccountActionResult> {
  const companyId = await companyOrNull();
  if (!companyId) return { ok: false, message: "Company not found." };
  const used = await sql`select 1 from payments where account_id = ${id} limit 1`;
  if (used[0]) return { ok: false, message: "Payments were recorded to this account. Archive it instead." };
  const rows = await sql`
    delete from payment_accounts where id = ${id} and company_id = ${companyId} returning id
  `;
  if (!rows[0]) return { ok: false, message: "Account not found." };
  refresh();
  return { ok: true };
}

/** Moves an account one place up or down within its method. */
export async function movePaymentAccount(id: string, direction: "up" | "down"): Promise<AccountActionResult> {
  const companyId = await companyOrNull();
  if (!companyId) return { ok: false, message: "Company not found." };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await sql.begin(async (tx: any) => {
    const [me] = await tx`
      select id, method from payment_accounts where id = ${id} and company_id = ${companyId} for update
    `;
    if (!me) return;
    const list: { id: string }[] = await tx`
      select id from payment_accounts
      where company_id = ${companyId} and method = ${me.method} and active
      order by sort, name
    `;
    const index = list.findIndex((a) => a.id === id);
    const other = index + (direction === "up" ? -1 : 1);
    if (index < 0 || other < 0 || other >= list.length) return;
    [list[index], list[other]] = [list[other], list[index]];
    for (const [i, a] of list.entries()) {
      await tx`update payment_accounts set sort = ${i + 1}, updated_at = now() where id = ${a.id}`;
    }
  });
  refresh();
  return { ok: true };
}
