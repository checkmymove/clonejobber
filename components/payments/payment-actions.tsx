"use client";

import { openPicker } from "@/components/date-field";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Mail, Trash2 } from "lucide-react";
import { ActionButton, MoreMenu } from "@/components/funnel/more-menu";
import { Field, inlineArea, inlineField } from "@/components/inline-edit-card";
import { CardTitle } from "@/components/funnel/document-cards";
import { Card } from "@/components/ui";
import { emailPaymentReceipt, removePayment, updatePayment } from "@/lib/payments/actions";
import { PAYMENT_METHODS } from "@/lib/payments/constants";

export function PaymentHeaderActions({ paymentId }: { paymentId: string }) {
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <MoreMenu
        items={[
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
      <ActionButton
        label="Send Receipt"
        icon={<Mail size={16} />}
        run={async () => {
          const result = await emailPaymentReceipt(paymentId);
          if (result.ok) router.refresh();
          return result;
        }}
      />
    </div>
  );
}

/** Details box under the client box, always open for editing; Save and Cancel show once something changes. */
export function PaymentDetailsCard({
  paymentId,
  method,
  paidOn,
  reference,
  details,
}: {
  paymentId: string;
  method: string;
  paidOn: string;
  reference: string;
  details: string;
}) {
  const router = useRouter();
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
    const result = await updatePayment(paymentId, draft);
    setPending(false);
    if (!result.ok) {
      setError(result.message || Object.values(result.errors ?? {})[0] || "Could not save.");
      return;
    }
    router.refresh();
  }

  return (
    <Card className="h-fit p-5">
      <CardTitle>Details</CardTitle>
      <div
        className="space-y-3"
        onKeyDown={(event) => {
          if (event.key === "Enter" && event.target instanceof HTMLInputElement && dirty) {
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
        {error ? <p className="text-sm font-semibold text-rose-700">{error}</p> : null}
        {dirty ? (
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setDraft(saved);
                setError("");
              }}
              className="h-9 rounded-xl border border-line bg-card px-3 text-sm font-bold text-ink hover:bg-cream"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void save()}
              disabled={pending}
              className="h-9 rounded-xl bg-ink px-3 text-sm font-bold text-white hover:opacity-90 disabled:opacity-60"
            >
              {pending ? "Saving…" : "Save"}
            </button>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
