"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Banknote, CreditCard, Landmark, Link2 } from "lucide-react";
import { openPicker } from "@/components/date-field";
import { ErrorText, Field, areaClass, attempt, inputClass, outlineButton, primaryButton } from "@/components/app/ui";
import { recordInvoicePayment, recordQuoteDeposit } from "@/lib/app/office-actions";
import { formatGBP } from "@/lib/format";
import { parseGbpToPence } from "@/lib/funnel/money";
import { accountFieldLabel } from "@/lib/payments/constants";

const METHODS = [
  { value: "bank_transfer", label: "Bank Transfer", icon: Landmark },
  { value: "payment_link", label: "Payment Link", icon: Link2 },
  { value: "card", label: "Card Machine", icon: CreditCard },
  { value: "cash", label: "Cash", icon: Banknote },
] as const;
type Method = (typeof METHODS)[number]["value"];
type Option = { id: string; label: string };

/** Records money already received. It charges nobody. */
export function CollectPayment({
  invoiceId,
  quoteId,
  balance,
  initial,
  today,
  details: startDetails,
  accounts,
}: {
  /** The invoice being paid, or the quote taking a deposit. */
  invoiceId?: string;
  quoteId?: string;
  /** Pence. Null for a deposit: any amount. */
  balance: number | null;
  initial: string;
  today: string;
  details: string;
  accounts: { bank_transfer: Option[]; card: Option[] };
}) {
  const router = useRouter();
  const [amount, setAmount] = useState(initial);
  const [method, setMethod] = useState<Method | null>(null);
  const [accountId, setAccountId] = useState("");
  const [paidOn, setPaidOn] = useState(today);
  const [reference, setReference] = useState("");
  const [details, setDetails] = useState(startDetails);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const pence = parseGbpToPence(amount);
  const amountError = pence === null || pence <= 0 ? "Enter an amount" : balance !== null && pence > balance ? `More than the balance of ${formatGBP(balance)}` : undefined;
  const options = method === "bank_transfer" || method === "card" ? accounts[method] : [];

  const choose = (next: Method) => {
    setMessage(null);
    setMethod(next);
    const list = next === "bank_transfer" || next === "card" ? accounts[next] : [];
    setAccountId(list.length === 1 ? list[0].id : "");
  };

  const record = () =>
    startTransition(async () => {
      if (!method) return;
      const input = { method, accountId: accountId || null, amount, paidOn, reference, details };
      const result = await attempt(() =>
        invoiceId ? recordInvoicePayment(invoiceId, input) : recordQuoteDeposit(quoteId ?? "", input),
      );
      if (!result.ok) {
        setMessage(result.message ?? "Could not record the payment.");
        return;
      }
      router.replace(invoiceId ? `/app/invoices/${invoiceId}` : `/app/records/quote/${quoteId}`);
      router.refresh();
    });

  return (
    <div className="space-y-3">
      <Field label="Amount (£)" error={amountError}>
        <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputClass} text-2xl font-extrabold`} />
      </Field>
      <div role="radiogroup" aria-label="Payment method" className="grid grid-cols-2 gap-2">
        {METHODS.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={method === value}
            onClick={() => choose(value)}
            className={`${outlineButton} ${method === value ? "border-accent! bg-accent-soft! text-accent!" : ""}`}
          >
            <Icon size={18} aria-hidden /> {label}
          </button>
        ))}
      </div>
      {method ? (
        <>
          {options.length ? (
            <Field label={accountFieldLabel(method)}>
              <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass}>
                <option value="">Choose…</option>
                {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </Field>
          ) : null}
          <Field label="Transaction date">
            <input type="date" value={paidOn} onClick={openPicker} onChange={(e) => setPaidOn(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Reference">
            <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={200} className={inputClass} />
          </Field>
          <Field label="Details">
            <textarea value={details} onChange={(e) => setDetails(e.target.value)} rows={2} maxLength={2000} className={areaClass} />
          </Field>
          <ErrorText>{message}</ErrorText>
          <button type="button" disabled={pending || Boolean(amountError) || !paidOn || (options.length > 0 && !accountId)} onClick={record} className={primaryButton}>
            {pending ? "Saving…" : `Record ${invoiceId ? "Payment" : "Deposit"} of ${formatGBP(pence ?? 0)}`}
          </button>
          <p className="text-center text-xs text-ink-soft">This records a payment you already received. Nobody is charged.</p>
        </>
      ) : null}
    </div>
  );
}
