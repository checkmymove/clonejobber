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
import { PAYMENT_METHODS } from "@/lib/payments/constants";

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
  paidOn,
  reference,
  details,
  children,
}: {
  paymentId: string;
  method: string;
  paidOn: string;
  reference: string;
  details: string;
  children?: ReactNode;
}) {
  const router = useRouter();
  const sender = useSendDialog();
  const saved = { method, paidOn, reference, details };
  const [draft, setDraft] = useState(saved);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => setDraft({ method, paidOn, reference, details }), [method, paidOn, reference, details]);
  const dirty =
    draft.method !== method || draft.paidOn !== paidOn || draft.reference !== reference || draft.details !== details;

  async function save() {
    setError("");
    setPending(true);
    if (dirty) {
      const result = await updatePayment(paymentId, draft);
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
                onChange={(e) => setDraft({ ...draft, method: e.target.value })}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </Field>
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
