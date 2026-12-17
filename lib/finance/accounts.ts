import "server-only";
import { sql } from "@/lib/db";
import type { AccountMethod, PaymentAccount } from "@/lib/payments/constants";

export type PaymentAccountRow = PaymentAccount & {
  sort: number;
  /** Payments recorded to this account. An account in use is archived, never deleted. */
  payments: number;
};

/** True when the error is "relation payment_accounts does not exist": migration 0031 not applied yet. */
export function isMissingFinanceSchema(error: unknown): boolean {
  const code = typeof error === "object" && error !== null ? (error as { code?: string }).code : undefined;
  return code === "42P01" || code === "42703";
}

/** The company's bank accounts and card terminals, in the order Finance shows them. */
export async function listPaymentAccounts(
  companyId: string,
  options: { includeArchived?: boolean } = {},
): Promise<PaymentAccountRow[]> {
  try {
    return await sql<PaymentAccountRow[]>`
      select a.id, a.method, a.name, a.provider, a.active, a.sort,
             (select count(*) from payments p where p.account_id = a.id)::int as payments
      from payment_accounts a
      where a.company_id = ${companyId}
        and (${Boolean(options.includeArchived)} or a.active)
      order by a.method, a.active desc, a.sort, a.name
    `;
  } catch (error) {
    if (isMissingFinanceSchema(error)) return [];
    throw error;
  }
}

/** Accounts a payment form offers: active ones per method. */
export async function accountsByMethod(companyId: string): Promise<Record<AccountMethod, PaymentAccount[]>> {
  const rows = await listPaymentAccounts(companyId);
  const pick = (method: AccountMethod) =>
    rows
      .filter((a) => a.method === method)
      .map(({ id, method: m, name, provider, active }) => ({ id, method: m, name, provider, active }));
  return { bank_transfer: pick("bank_transfer"), card: pick("card") };
}
