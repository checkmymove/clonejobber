"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClientPicker, type ClientChoice } from "@/components/app/client-picker";
import { LinesEditor, fromLines, toLines, type Amounts, type CatalogChoice } from "@/components/app/lines-editor";
import { Box, ErrorText, Field, attempt, inputClass, primaryButton } from "@/components/app/ui";
import { openPicker } from "@/components/date-field";
import { createInvoiceFromApp } from "@/lib/app/funnel-actions";

/** Invoice that comes from no job. A job's own invoice is made from the job. */
export function InvoiceForm({
  clients,
  initialClient,
  catalog,
  terms,
  subject: firstSubject,
  today,
}: {
  clients: ClientChoice[];
  initialClient: ClientChoice | null;
  catalog: CatalogChoice[];
  terms: { value: string; label: string }[];
  subject: string;
  today: string;
}) {
  const router = useRouter();
  const [client, setClient] = useState(initialClient);
  const [subject, setSubject] = useState(firstSubject);
  const [issuedOn, setIssuedOn] = useState(today);
  const [paymentTerms, setTerms] = useState("due_on_receipt");
  const [lines, setLines] = useState(() => toLines([]));
  const [amounts, setAmounts] = useState<Amounts>({ discount: "", tax: "" });
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = () =>
    startTransition(async () => {
      if (!client) {
        setMessage("Select a client");
        return;
      }
      const result = await attempt(() =>
        createInvoiceFromApp({ clientId: client.id, subject, paymentTerms, issuedOn, discount: amounts.discount, tax: amounts.tax, lines: fromLines(lines) }),
      );
      if (!result.ok || !("id" in result) || !result.id) {
        setMessage(result.message ?? "Could not save the invoice.");
        return;
      }
      router.replace(`/app/invoices/${result.id}`);
      router.refresh();
    });

  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <ClientPicker clients={clients} client={client} onChange={setClient} />
      <Box title="Invoice">
        <div className="space-y-3">
          <Field label="Subject">
            <input value={subject} onChange={(e) => setSubject(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Issued">
            <input type="date" value={issuedOn} onClick={openPicker} onChange={(e) => setIssuedOn(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Payment due">
            <select value={paymentTerms} onChange={(e) => setTerms(e.target.value)} className={inputClass}>
              {terms.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </Field>
        </div>
      </Box>
      <LinesEditor lines={lines} onLines={setLines} amounts={amounts} onAmounts={setAmounts} catalog={catalog} />
      <ErrorText>{message}</ErrorText>
      <button type="submit" disabled={pending} className={primaryButton}>{pending ? "Saving…" : "Save invoice"}</button>
    </form>
  );
}
