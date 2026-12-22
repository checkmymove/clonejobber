"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClientPicker, type ClientChoice } from "@/components/app/client-picker";
import { LinesEditor, fromLines, toLines, type Amounts, type CatalogChoice } from "@/components/app/lines-editor";
import { Box, ErrorText, Field, areaClass, attempt, inputClass, primaryButton } from "@/components/app/ui";
import { openPicker } from "@/components/date-field";
import { TimeField, toTime24 } from "@/components/time-field";
import { saveQuoteFromApp } from "@/lib/app/funnel-actions";

export type QuoteFormValues = {
  requestId?: string;
  title: string;
  moveDate: string;
  moveTime: string;
  inventory: string;
  propertyAddress: string;
  /** Terms and conditions the client reads. */
  terms: string;
  notes: string;
  lines: { name: string; qty: string; unitPrice: string; description: string }[];
  amounts: Required<Amounts>;
};

export function QuoteForm({
  quoteId,
  clients,
  initialClient,
  values,
  catalog,
}: {
  quoteId: string | null;
  clients: ClientChoice[];
  initialClient: ClientChoice | null;
  values: QuoteFormValues;
  catalog: CatalogChoice[];
}) {
  const router = useRouter();
  const [client, setClient] = useState(initialClient);
  const [form, setForm] = useState({ ...values, moveTime: toTime24(values.moveTime) });
  const [lines, setLines] = useState(() => toLines(values.lines));
  const [amounts, setAmounts] = useState<Amounts>(values.amounts);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });

  const save = () =>
    startTransition(async () => {
      if (!client) {
        setMessage("Select a client");
        return;
      }
      const result = await attempt(() =>
        saveQuoteFromApp(quoteId, {
          clientId: client.id, requestId: form.requestId, title: form.title, message: form.terms, notes: form.notes,
          validUntil: form.moveDate, moveTime: form.moveTime, inventory: form.inventory,
          propertyAddress: form.propertyAddress || [client.address, client.postcode].filter(Boolean).join(", "),
          discount: amounts.discount, tax: amounts.tax, deposit: amounts.deposit, lines: fromLines(lines),
        }),
      );
      if (!result.ok || !("id" in result) || !result.id) {
        setMessage(result.message ?? "Could not save the quote.");
        return;
      }
      router.replace(`/app/records/quote/${result.id}`);
      router.refresh();
    });

  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <ClientPicker clients={clients} client={client} onChange={setClient} fixed={Boolean(quoteId || values.requestId)} />
      <Box title="Move">
        <div className="space-y-3">
          <Field label="Title">
            <input value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="Removal service" className={inputClass} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Move date">
              <input type="date" value={form.moveDate} onClick={openPicker} onChange={(e) => set({ moveDate: e.target.value })} className={inputClass} />
            </Field>
            <div className="text-sm font-bold text-ink">
              <span className="mb-1 block">Time</span>
              <TimeField ariaLabel="Move time" value={form.moveTime} onChange={(moveTime) => set({ moveTime })} className={inputClass} />
            </div>
          </div>
        </div>
      </Box>
      <LinesEditor lines={lines} onLines={setLines} amounts={amounts} onAmounts={setAmounts} catalog={catalog} />
      <Box title="Inventory list">
        <textarea aria-label="Inventory list" value={form.inventory} onChange={(e) => set({ inventory: e.target.value })} rows={5} className={areaClass} />
      </Box>
      <Box title="Terms and conditions">
        <details>
          <summary className="cursor-pointer py-1 text-sm font-bold text-accent">Show and edit</summary>
          <textarea aria-label="Terms and conditions" value={form.terms} onChange={(e) => set({ terms: e.target.value })} rows={14} className={`${areaClass} mt-2`} />
        </details>
      </Box>
      <Box title="Internal notes">
        <textarea aria-label="Internal notes" value={form.notes} onChange={(e) => set({ notes: e.target.value })} rows={3} className={areaClass} />
      </Box>
      <ErrorText>{message}</ErrorText>
      <button type="submit" disabled={pending} className={primaryButton}>{pending ? "Saving…" : "Save quote"}</button>
    </form>
  );
}
