"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClientPicker, type ClientChoice } from "@/components/app/client-picker";
import { LinesEditor, fromLines, toLines, type Amounts, type CatalogChoice } from "@/components/app/lines-editor";
import { Box, ErrorText, Field, attempt, inputClass, primaryButton } from "@/components/app/ui";
import { NO_VISIT, VisitFields, type VisitValues } from "@/components/app/visit-fields";
import { createJobFromApp } from "@/lib/app/funnel-actions";
import { addMinutesToClock } from "@/lib/schedule/dates";

export type JobFormValues = {
  quoteId?: string;
  title: string;
  notes: string;
  propertyAddress: string;
  lines: { name: string; qty: string; unitPrice: string; description: string }[];
  amounts: Amounts;
  /** One visit, or packing and removal when the client asked for packing. */
  visits: { title: string; heading: string; values?: Partial<VisitValues> }[];
  minutes?: number;
  /** Moving date and time of the quote, offered on the visit. */
  move: { date: string; start: string; label: string } | null;
};

const addressOf = (c: ClientChoice) => [c.address, c.postcode].filter(Boolean).join(", ");

/** New job, on its own or converting a quote. Without a date it is saved unscheduled. */
export function JobForm({
  clients,
  initialClient,
  values,
  catalog,
  team,
}: {
  clients: ClientChoice[];
  initialClient: ClientChoice | null;
  values: JobFormValues;
  catalog: CatalogChoice[];
  team: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [client, setClient] = useState(initialClient);
  const [title, setTitle] = useState(values.title);
  const [pickup, setPickup] = useState(() => (initialClient && !values.quoteId ? addressOf(initialClient) : ""));
  const [delivery, setDelivery] = useState("");
  const [lines, setLines] = useState(() => toLines(values.lines));
  const [amounts, setAmounts] = useState(values.amounts);
  const [visits, setVisits] = useState(() => values.visits.map((v) => ({ ...NO_VISIT, ...v.values })));
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const setVisit = (i: number, value: VisitValues) => setVisits(visits.map((v, x) => (x === i ? value : v)));

  const save = () =>
    startTransition(async () => {
      if (!client) {
        setMessage("Select a client");
        return;
      }
      const planned = visits.map((v, i) => ({ ...v, title: values.visits[i].title }));
      const result = await attempt(() =>
        createJobFromApp({
          clientId: client.id, quoteId: values.quoteId, title, notes: values.notes, propertyAddress: values.propertyAddress,
          pickupAddress: pickup, deliveryAddress: delivery, discount: amounts.discount, tax: amounts.tax, lines: fromLines(lines),
          // The removal first: the job's own date follows its first visit.
          visits: planned.reverse(),
        }),
      );
      if (!result.ok || !("id" in result) || !result.id) {
        setMessage(result.message ?? "Could not save the job.");
        return;
      }
      router.replace(`/app/jobs/${result.id}`);
      router.refresh();
    });

  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <ClientPicker
        clients={clients}
        client={client}
        fixed={Boolean(values.quoteId)}
        onChange={(c) => {
          setClient(c);
          if (c && !pickup) setPickup(addressOf(c));
        }}
      />
      <Box title="Job">
        <div className="space-y-3">
          <Field label="Title">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Removal service" className={inputClass} />
          </Field>
          {values.quoteId ? null : (
            <>
              <Field label="Collection address">
                <input value={pickup} onChange={(e) => setPickup(e.target.value)} className={inputClass} />
              </Field>
              <Field label="Delivery address">
                <input value={delivery} onChange={(e) => setDelivery(e.target.value)} className={inputClass} />
              </Field>
            </>
          )}
        </div>
      </Box>
      {values.visits.map((v, i) => (
        <Box key={v.heading} title={v.heading}>
          {values.move && visits[i].date !== values.move.date ? (
            <button type="button" onClick={() => {
                const start = visits[i].start || values.move!.start;
                setVisit(i, { ...visits[i], date: values.move!.date, start, end: visits[i].end || (start && values.minutes ? addMinutesToClock(start, values.minutes) : "") });
              }} className="mb-2 min-h-11 text-left text-sm font-bold text-accent">
              Use the move date: {values.move.label}
            </button>
          ) : null}
          <VisitFields value={visits[i]} onChange={(value) => setVisit(i, value)} team={team} minutes={values.minutes} />
          <p className="mt-2 text-xs text-ink-soft">Leave the date empty to schedule it later.</p>
        </Box>
      ))}
      <LinesEditor lines={lines} onLines={setLines} amounts={amounts} onAmounts={setAmounts} catalog={catalog} />
      <ErrorText>{message}</ErrorText>
      <button type="submit" disabled={pending} className={primaryButton}>{pending ? "Saving…" : "Save job"}</button>
    </form>
  );
}
