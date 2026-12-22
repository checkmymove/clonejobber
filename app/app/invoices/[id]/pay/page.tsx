import { notFound, redirect } from "next/navigation";
import { CollectPayment } from "@/components/app/collect-payment";
import { PageTitle } from "@/components/app/ui";
import { getAppInvoice } from "@/lib/app/office";
import { requireManager } from "@/lib/auth/member";
import { accountsByMethod } from "@/lib/finance/accounts";
import { penceToInput, todayLondonInput } from "@/lib/format";
import { accountLabel } from "@/lib/payments/constants";

export const dynamic = "force-dynamic";

export default async function CollectPaymentPage({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireManager();
  const { id } = await params;
  const inv = await getAppInvoice(member, id);
  if (!inv) notFound();
  if (inv.balance <= 0 || inv.status === "cancelled" || inv.status === "bad_debt") redirect(`/app/invoices/${id}`);
  const accounts = await accountsByMethod(member.companyId);
  const options = (list: (typeof accounts)["card"]) => list.map((a) => ({ id: a.id, label: accountLabel(a) }));
  return (
    <>
      <PageTitle title="Collect Payment" subtitle={`${inv.client_name} · Invoice ${inv.number}`} back={`/app/invoices/${id}`} />
      <CollectPayment
        invoiceId={id}
        balance={inv.balance}
        initial={penceToInput(inv.balance)}
        today={todayLondonInput()}
        details={`Payment applied to Invoice ${inv.number}`}
        accounts={{ bank_transfer: options(accounts.bank_transfer), card: options(accounts.card) }}
      />
    </>
  );
}
