import { notFound } from "next/navigation";
import { LinkedRecords } from "@/components/app/linked-records";
import { SendDocument } from "@/components/app/send-document";
import { Box, PageTitle } from "@/components/app/ui";
import { sendDraftFor } from "@/lib/app/forms";
import { requireManager } from "@/lib/auth/member";
import { sql } from "@/lib/db";
import { getValidAccessToken } from "@/lib/email/google";
import { formatDateNumericLondon, formatGBP } from "@/lib/format";
import { isUuid } from "@/lib/funnel/validation";
import { paymentMethodLabel } from "@/lib/payments/constants";
import { getPaymentDetail } from "@/lib/payments/queries";

export const dynamic = "force-dynamic";

export default async function AppPayment({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireManager();
  const { id } = await params;
  if (!isUuid(id) || !(await sql`select 1 from payments where id = ${id} and company_id = ${member.companyId}`).length) notFound();
  const [p, draft, gmail] = await Promise.all([
    getPaymentDetail(id), sendDraftFor("payment", id), getValidAccessToken(member.companyId).catch(() => null),
  ]);
  if (!p) notFound();
  const facts: [string, string][] = [
    ["Date", formatDateNumericLondon(p.paid_on)],
    ["Method", paymentMethodLabel(p.method)],
    ...(p.account ? [["Account", p.account.name] as [string, string]] : []),
    ...(p.reference ? [["Reference", p.reference] as [string, string]] : []),
    ...p.allocations.map((a) => [`Invoice ${a.number}`, formatGBP(a.amount)] as [string, string]),
  ];
  return (
    <>
      <PageTitle title={p.kind === "deposit" ? "Deposit" : "Payment"} subtitle={p.client_name} back="/app/search?kind=payments" />
      <div className="space-y-3">
        <p className="rounded-2xl border border-line bg-card p-4 text-2xl font-extrabold text-ink">{formatGBP(p.amount)}</p>
        <SendDocument kind="payment" id={id} draft={draft} sent={Boolean(p.receipt_sent_at)} connected={Boolean(gmail)} />
        <Box title="Details">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm text-ink">
            {facts.map(([label, value]) => (
              <div key={label} className="contents"><dt className="text-ink-soft">{label}</dt><dd className="text-right font-semibold">{value}</dd></div>
            ))}
          </dl>
          {p.details ? <p className="mt-2 whitespace-pre-wrap text-sm text-ink-soft">{p.details}</p> : null}
        </Box>
        <LinkedRecords clientId={p.client_id} quoteId={p.quote_id} invoiceId={p.allocations[0]?.invoice_id} current={id} />
      </div>
    </>
  );
}
