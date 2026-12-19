"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { openPicker } from "@/components/date-field";
import { EditDialog } from "@/components/edit-dialog";
import { inlineField } from "@/components/inline-edit-card";
import { deleteExpenseAction, saveExpenseAction } from "@/lib/expenses/actions";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_METHODS,
  categoryLabel,
  isFixedCategory,
  type ExpenseInput,
} from "@/lib/expenses/constants";
import { formatGBP, padMoney, penceToInput } from "@/lib/format";

/** The expense being edited: what Finance › Expenses knows of an expense row. */
export type EditableExpense = {
  id: string;
  date: string;
  category: string;
  description: string;
  vendor: string;
  method: string;
  amount: number;
  job_id: string | null;
  fixed: boolean;
  /** Team member who paid it, reimbursed with payroll. */
  member_id?: string | null;
};

// One dialog per page, opened from the header's Add expense or from a row of the list.
let current: EditableExpense | "new" | null = null;
const listeners = new Set<() => void>();

export function openExpenseEditor(next: EditableExpense | "new" | null) {
  current = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function AddExpenseButton() {
  return (
    <button
      type="button"
      onClick={() => openExpenseEditor("new")}
      className="inline-flex h-10 items-center gap-2 rounded-xl bg-ink px-4 text-sm font-bold text-white hover:opacity-90"
    >
      <Plus size={16} aria-hidden />
      Add expense
    </button>
  );
}

const label = "mb-1 block text-[13px] text-ink-soft";

export function ExpenseEditorHost({
  jobs,
  team = [],
  today,
}: {
  jobs: { id: string; label: string }[];
  team?: { id: string; name: string }[];
  today: string;
}) {
  const editing = useSyncExternalStore(subscribe, () => current, () => null);
  if (!editing) return null;
  return (
    <ExpenseEditor
      key={editing === "new" ? "new" : editing.id}
      expense={editing === "new" ? null : editing}
      jobs={jobs}
      team={team}
      today={today}
      onClose={() => openExpenseEditor(null)}
    />
  );
}

function ExpenseEditor({
  expense,
  jobs,
  team,
  today,
  onClose,
}: {
  expense: EditableExpense | null;
  jobs: { id: string; label: string }[];
  team: { id: string; name: string }[];
  today: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<ExpenseInput & { fixed: boolean }>(
    expense
      ? {
          spentOn: expense.date,
          category: expense.category,
          description: expense.description,
          vendor: expense.vendor,
          amount: penceToInput(expense.amount),
          paymentMethod: expense.method,
          jobId: expense.job_id ?? "",
          fixed: expense.fixed,
          memberId: expense.member_id ?? "",
        }
      : {
          spentOn: today,
          category: "rent",
          description: "",
          vendor: "",
          amount: "",
          paymentMethod: "direct_debit",
          jobId: "",
          fixed: true,
          memberId: "",
        },
  );
  // A new expense's Fixed tick follows its category until the user sets it.
  const [fixedTouched, setFixedTouched] = useState(Boolean(expense));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const patch = (values: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...values }));

  async function save() {
    setPending(true);
    setError(null);
    const result = await saveExpenseAction(expense?.id ?? null, { ...draft, amount: padMoney(draft.amount) });
    setPending(false);
    if (!result.ok) return setError(result.message ?? "Could not save the expense.");
    onClose();
    router.refresh();
  }

  async function remove() {
    if (!expense || !window.confirm(`Delete this expense of ${formatGBP(expense.amount)}?`)) return;
    setPending(true);
    const result = await deleteExpenseAction(expense.id);
    setPending(false);
    if (!result.ok) return setError(result.message ?? "Could not delete the expense.");
    onClose();
    router.refresh();
  }

  return (
    <EditDialog
      eyebrow={expense ? "Edit expense" : "New expense"}
      title={expense ? expense.description || expense.vendor || categoryLabel(expense.category) : "Add expense"}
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
          <span className={label}>Amount (£)</span>
          <input
            inputMode="decimal"
            placeholder="0.00"
            value={draft.amount}
            onChange={(e) => patch({ amount: e.target.value })}
            onBlur={(e) => patch({ amount: padMoney(e.target.value) })}
            className={`${inlineField} text-right`}
          />
        </label>
        <label className="block">
          <span className={label}>Category</span>
          <select
            value={draft.category}
            onChange={(e) =>
              patch({ category: e.target.value, ...(fixedTouched ? {} : { fixed: isFixedCategory(e.target.value) }) })
            }
            className={inlineField}
          >
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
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
        {team.length ? (
          <label className="block sm:col-span-2">
            <span className={label}>Reimburse to</span>
            <select value={draft.memberId ?? ""} onChange={(e) => patch({ memberId: e.target.value })} className={inlineField}>
              <option value="">Nobody (paid by the business)</option>
              {team.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} (paid it, owed back with payroll)
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="block sm:col-span-2">
          <span className={label}>Description</span>
          <input
            placeholder="Storage unit, December"
            value={draft.description}
            onChange={(e) => patch({ description: e.target.value })}
            className={inlineField}
          />
        </label>
        <label className="block">
          <span className={label}>Supplier</span>
          <input value={draft.vendor} onChange={(e) => patch({ vendor: e.target.value })} className={inlineField} />
        </label>
        <label className="block">
          <span className={label}>Job (optional)</span>
          <select value={draft.jobId} onChange={(e) => patch({ jobId: e.target.value })} className={inlineField}>
            <option value="">No job</option>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-start gap-2.5 rounded-lg border border-line px-3 py-2.5 sm:col-span-2">
          <input
            type="checkbox"
            checked={draft.fixed}
            onChange={(e) => {
              setFixedTouched(true);
              patch({ fixed: e.target.checked });
            }}
            className="mt-0.5 size-4 accent-[#388623]"
          />
          <span>
            <span className="block text-sm font-semibold text-ink">Fixed expense</span>
            <span className="block text-xs text-ink-soft">
              A cost of running the business, paid whatever the work: rent, insurance, vehicle lease, software.
            </span>
          </span>
        </label>
      </div>
      {expense ? (
        <button
          type="button"
          onClick={() => void remove()}
          disabled={pending}
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-rose-700 hover:underline disabled:opacity-50"
        >
          <Trash2 size={15} aria-hidden />
          Delete expense
        </button>
      ) : null}
    </EditDialog>
  );
}
