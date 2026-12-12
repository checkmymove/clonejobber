"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { openPicker } from "@/components/date-field";
import { EditDialog } from "@/components/edit-dialog";
import { inlineField } from "@/components/inline-edit-card";
import type { JobExpense } from "@/components/jobs/job-expenses-card";
import { saveExpenseAction } from "@/lib/expenses/actions";
import { EXPENSE_CATEGORIES, EXPENSE_METHODS, categoryLabel } from "@/lib/expenses/constants";
import { padMoney, penceToInput } from "@/lib/format";

const label = "mb-1 block text-[13px] text-ink-soft";

/** Edits an expense from its row on the job page. Same record as the Expenses page. */
export function ExpenseDialog({ jobId, expense, onClose }: { jobId: string; expense: JobExpense; onClose: () => void }) {
  const router = useRouter();
  const [draft, setDraft] = useState({
    spentOn: expense.spent_on,
    category: expense.category,
    description: expense.description,
    vendor: expense.vendor,
    amount: penceToInput(expense.amount),
    paymentMethod: expense.payment_method,
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const patch = (values: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...values }));

  const save = async () => {
    setPending(true);
    setError(null);
    const result = await saveExpenseAction(expense.id, { ...draft, amount: padMoney(draft.amount), jobId });
    setPending(false);
    if (!result.ok) return setError(result.message ?? "Could not save the expense.");
    onClose();
    router.refresh();
  };

  return (
    <EditDialog
      eyebrow="Edit expense"
      title={expense.description || expense.vendor || categoryLabel(expense.category)}
      error={error}
      pending={pending}
      onSave={() => void save()}
      onClose={onClose}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={label}>Date</span>
          <input
            type="date"
            value={draft.spentOn}
            onClick={openPicker}
            onChange={(e) => patch({ spentOn: e.target.value })}
            className={inlineField}
          />
        </label>
        <label className="block">
          <span className={label}>Category</span>
          <select value={draft.category} onChange={(e) => patch({ category: e.target.value })} className={inlineField}>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block sm:col-span-2">
          <span className={label}>Description</span>
          <input value={draft.description} onChange={(e) => patch({ description: e.target.value })} className={inlineField} />
        </label>
        <label className="block sm:col-span-2">
          <span className={label}>Supplier</span>
          <input value={draft.vendor} onChange={(e) => patch({ vendor: e.target.value })} className={inlineField} />
        </label>
        <label className="block">
          <span className={label}>Amount (£)</span>
          <input
            inputMode="decimal"
            value={draft.amount}
            onChange={(e) => patch({ amount: e.target.value })}
            onBlur={(e) => patch({ amount: padMoney(e.target.value) })}
            className={`${inlineField} text-right`}
          />
        </label>
        <label className="block">
          <span className={label}>Paid by</span>
          <select value={draft.paymentMethod} onChange={(e) => patch({ paymentMethod: e.target.value })} className={inlineField}>
            {EXPENSE_METHODS.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </EditDialog>
  );
}
