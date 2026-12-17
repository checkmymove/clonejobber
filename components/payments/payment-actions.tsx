"use client";

import { openPicker } from "@/components/date-field";
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { FileDown, Mail, Trash2 } from "lucide-react";
import { ActionButton, MoreMenu } from "@/components/funnel/more-menu";
import { Field, inlineArea, inlineField } from "@/components/inline-edit-card";
import { CardTitle } from "@/components/funnel/document-cards";
import { Card } from "@/components/ui";
import { SendDialog, useSendDialog } from "@/components/funnel/send-dialog";
import { removePayment, updatePayment } from "@/lib/payments/actions";
import {
  PAYMENT_METHODS,
  accountFieldLabel,
  accountLabel,
  isAccountMethod,
  type PaymentAccount,
} from "@/lib/payments/constants";

export function PaymentHeaderActions({ paymentId }: { paymentId: string }) {
  const router = useRouter();
  const sender = useSendDialog();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <MoreMenu
        items={[
          {
            kind: "link",
            label: "Download PDF",
            icon: <FileDown size={18} />,
            href: `/api/payments/${paymentId}/pdf`,
            file: true,
          },
          { kind: "separator" },
          {
            kind: "action",
            label: "Delete",
            icon: <Trash2 size={18} />,
            danger: true,
            confirm: "Delete this payment? The invoice balance goes back up.",
            run: () => removePayment(paymentId),
          },
        ]}
      />
      {/* Same dialog as the funnel: email with live preview and the receipt PDF attached, plus a text. */}
      <ActionButton label="Send Receipt" icon={<Mail size={16} />} run={() => sender.open("payment", paymentId)} />
      {sender.draft ? (
        <SendDialog
          draft={sender.draft}
          onClose={sender.close}
          onDone={() => {
            sender.close();
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * Details box (always open for editing) plus whatever follows it on the page, with the page's
 * Cancel and Save at the bottom right. Save stores any change and then opens the send dialog
 * with the receipt preview (email & text), as the funnel pages do.
 */
export function PaymentEditor({
  paymentId,
  method,
  accountId,
  accounts,
  paidOn,
  reference,
  details,
  children,
}: {
  paymentId: string;
  method: string;
  accountId: string | null;
  /** Every account of the company, archived ones included (the payment may use one). */
  accounts: PaymentAccount[];
  paidOn: string;
  reference: string;
  details: string;
  children?: ReactNode;
}) {
  const router = useRouter();
  const sender = useSendDialog();
  const saved = { method, accountId: accountId ?? "", paidOn, reference, details };
  const [draft, setDraft] = useState(saved);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(
    () => setDraft({ method, accountId: accountId ?? "", paidOn, reference, details }),
    [method, accountId, paidOn, reference, details],
  );
  const dirty =
    draft.method !== method ||
    draft.accountId !== (accountId ?? "") ||
    draft.paidOn !== paidOn ||
    draft.reference !== reference ||
    draft.details !== details;
  // Active accounts of the chosen method, plus the payment's own account if it was archived.
  const methodAccounts = accounts.filter(
    (a) => a.method === draft.method && (a.active || a.id === accountId),
  );
  const pickAccount = (m: string) =>
    !isAccountMethod(m) ? "" : m === method && accountId ? accountId : (accounts.find((a) => a.method === m && a.active)?.id ?? "");

  async function save() {
    setError("");
    setPending(true);
    if (dirty) {
      const result = await updatePayment(paymentId, {
        ...draft,
        accountId: isAccountMethod(draft.method) ? draft.accountId || null : null,
      });
      if (!result.ok) {
        setPending(false);
        setError(result.message || Object.values(result.errors ?? {})[0] || "Could not save.");
        return;
      }
      router.refresh();
    }
    const opened = await sender.open("payment", paymentId);
    setPending(false);
    if (!opened.ok) setError(opened.message || "Could not prepare the receipt.");
  }

  function cancel() {
    if (dirty) {
      setDraft(saved);
      setError("");
    } else {
      router.push("/pagamentos");
    }
  }

  return (
    <>
      <Card className="h-fit p-5">
        <CardTitle>Details</CardTitle>
        <div
          className="space-y-3"
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
              event.preventDefault();
              void save();
            }
          }}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Method">
              <select
                className={inlineField}
                value={draft.method}
                onChange={(e) => setDraft({ ...draft, method: e.target.value, accountId: pickAccount(e.target.value) })}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
                {method === "other" ? <option value="other">Other</option> : null}
              </select>
            </Field>
            {methodAccounts.length ? (
              <Field label={accountFieldLabel(draft.method)}>
                <select
                  className={inlineField}
                  value={draft.accountId}
                  onChange={(e) => setDraft({ ...draft, accountId: e.target.value })}
                >
                  {!draft.accountId ? <option value="">Choose an account</option> : null}
                  {methodAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {accountLabel(a)}
                      {a.active ? "" : " (archived)"}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            <Field label="Transaction date">
              <input
                type="date"
                onClick={openPicker}
                className={inlineField}
                value={draft.paidOn}
                onChange={(e) => setDraft({ ...draft, paidOn: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Reference number">
            <input
              className={inlineField}
              value={draft.reference}
              onChange={(e) => setDraft({ ...draft, reference: e.target.value })}
            />
          </Field>
          <Field label="Details">
            <textarea
              className={inlineArea}
              value={draft.details}
              onChange={(e) => setDraft({ ...draft, details: e.target.value })}
            />
          </Field>
        </div>
      </Card>

      {children}

      <div className="flex flex-wrap items-center justify-end gap-3">
        {error ? <p className="mr-auto text-sm font-semibold text-rose-700">{error}</p> : null}
        <button
          type="button"
          onClick={cancel}
          disabled={pending}
          className="h-10 rounded-xl border border-line bg-card px-4 text-sm font-bold text-ink hover:bg-cream disabled:opacity-60"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => void save()}
          disabled={pending}
          className="h-10 rounded-xl bg-ink px-4 text-sm font-bold text-white hover:opacity-90 disabled:opacity-60"
        >
          {pending ? "Saving…" : "Save"}
        </button>
      </div>

      {sender.draft ? (
        <SendDialog
          draft={sender.draft}
          onClose={sender.close}
          onDone={() => {
            sender.close();
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}
