import { notFound } from "next/navigation";
import { CollectPayment } from "@/components/app/collect-payment";
import { PageTitle } from "@/components/app/ui";
import { amountInput } from "@/lib/app/forms";
import { ownsRecord } from "@/lib/app/office";
import { requireManager } from "@/lib/auth/member";
import { accountsByMethod } from "@/lib/finance/accounts";
import { todayLondonInput } from "@/lib/format";
import { accountLabel } from "@/lib/payments/constants";
import { getQuoteDeposits } from "@/lib/payments/queries";
import { getQuoteDetail } from "@/lib/quotes/queries";

export const dynamic = "force-dynamic";

export default async function CollectDeposit({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireManager();
  const { id } = await params;
  if (!(await ownsRecord(member, "quote", id))) notFound();
  const [q, deposits, accounts] = await Promise.all([getQuoteDetail(id), getQuoteDeposits(id), accountsByMethod(member.companyId)]);
  if (!q || q.archived_at) notFound();
  const options = (list: (typeof accounts)["card"]) => list.map((a) => ({ id: a.id, label: accountLabel(a) }));
  return (
    <>
      <PageTitle title="Collect Deposit" subtitle={`${q.client_name} · Quote ${q.number}`} back={`/app/records/quote/${id}`} />
      <CollectPayment
        quoteId={id}
        balance={null}
        initial={amountInput(Math.max(0, deposits.required - deposits.collected))}
        today={todayLondonInput()}
        details={`Deposit for Quote ${q.number}`}
        accounts={{ bank_transfer: options(accounts.bank_transfer), card: options(accounts.card) }}
      />
    </>
  );
}
