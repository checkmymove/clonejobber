import { FinanceHeader } from "@/components/finance/finance-header";
import { PaymentMethodsManager } from "@/components/finance/payment-methods-manager";
import { getCompanyId } from "@/lib/company";
import { listPaymentAccounts } from "@/lib/finance/accounts";

export const dynamic = "force-dynamic";

/**
 * Finance › Payment methods. The six methods are fixed; bank transfer and credit/debit card
 * take the business's own accounts (its bank accounts, its card terminals), which payments
 * then name and the Payments tab totals.
 */
export default async function PaymentMethodsPage() {
  const companyId = await getCompanyId();
  const accounts = companyId ? await listPaymentAccounts(companyId, { includeArchived: true }) : [];
  return (
    <div>
      <FinanceHeader tab="methods" />
      <PaymentMethodsManager accounts={accounts} />
    </div>
  );
}
