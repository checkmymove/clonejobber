"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { openPicker } from "@/components/date-field";
import { ErrorText, Field, attempt, inputClass, primaryButton } from "@/components/app/ui";
import { addExpenseFromApp } from "@/lib/app/actions";
import { EXPENSE_CATEGORIES, EXPENSE_METHODS } from "@/lib/expenses/constants";

// What a crew buys on the road; the office costs stay on the desktop.
const ROAD = ["fuel", "tolls_parking", "materials", "food", "van_hire", "equipment", "other"];

export function NewExpenseForm({
  today,
  visits,
  manager,
  linked,
}: {
  today: string;
  visits: { id: string; label: string }[];
  manager: boolean;
  /** The login has a team member, so an expense can be theirs. */
  linked: boolean;
}) {
  const router = useRouter();
  const blank = { spentOn: today, category: "fuel", description: "", vendor: "", amount: "", paymentMethod: "card", visitId: "", outOfPocket: !manager };
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const set = (patch: Partial<typeof blank>) => {
    setSaved(false);
    setForm({ ...form, ...patch });
  };
  const categories = EXPENSE_CATEGORIES.filter((c) => manager || ROAD.includes(c.key));

  const save = () =>
    startTransition(async () => {
      const result = await attempt(() => addExpenseFromApp(form));
      setErrors("errors" in result ? result.errors ?? {} : {});
      setMessage(result.ok ? null : result.message ?? "Could not save the expense.");
      if (!result.ok) return;
      setForm(blank);
      setSaved(true);
      router.refresh();
    });

  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <Field label="Amount (£)" error={errors.amount}>
        <input inputMode="decimal" value={form.amount} onChange={(e) => set({ amount: e.target.value })} className={`${inputClass} text-2xl font-extrabold`} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Category" error={errors.category}>
          <select value={form.category} onChange={(e) => set({ category: e.target.value })} className={inputClass}>
            {categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
        </Field>
        <Field label="Date" error={errors.spentOn}>
          <input type="date" value={form.spentOn} onClick={openPicker} onChange={(e) => set({ spentOn: e.target.value })} className={inputClass} />
        </Field>
      </div>
      <Field label="Description" error={errors.description}>
        <input value={form.description} onChange={(e) => set({ description: e.target.value })} maxLength={300} className={inputClass} />
      </Field>
      <Field label="Shop or supplier (optional)" error={errors.vendor}>
        <input value={form.vendor} onChange={(e) => set({ vendor: e.target.value })} maxLength={120} className={inputClass} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Paid by" error={errors.paymentMethod}>
          <select value={form.paymentMethod} onChange={(e) => set({ paymentMethod: e.target.value })} className={inputClass}>
            {EXPENSE_METHODS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
          </select>
        </Field>
        <Field label="Job (optional)">
          <select value={form.visitId} onChange={(e) => set({ visitId: e.target.value })} className={inputClass}>
            <option value="">None</option>
            {visits.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
          </select>
        </Field>
      </div>
      {manager && linked ? (
        <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-ink">
          <input type="checkbox" checked={form.outOfPocket} onChange={(e) => set({ outOfPocket: e.target.checked })} className="h-5 w-5 accent-[#2f7d3b]" />
          I paid this myself (reimburse me)
        </label>
      ) : null}
      {manager ? null : <p className="text-sm text-ink-soft">Saved as paid by you, to be reimbursed.</p>}
      <ErrorText>{message}</ErrorText>
      {saved ? <p role="status" className="rounded-xl bg-accent-soft p-3 text-sm font-bold text-accent">✓ Expense saved</p> : null}
      <button type="submit" disabled={pending} className={primaryButton}>{pending ? "Saving…" : "Save expense"}</button>
    </form>
  );
}
