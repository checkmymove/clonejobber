"use client";

import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { CardIcon } from "@/components/card-icon";
import { InlineEditCard, inlineArea } from "@/components/inline-edit-card";
import { saveInvoiceTerms } from "@/lib/invoices/actions";

/** Terms and conditions on the invoice, collapsed behind its arrow like the quote's. */
export function InvoiceTermsCard({ id, terms }: { id: string; terms: string }) {
  const [message, setMessage] = useState(terms);
  useEffect(() => setMessage(terms), [terms]);
  return (
    <InlineEditCard
      className="h-fit p-5 xl:col-span-2"
      title="Terms and conditions"
      fitContent
      icon={<CardIcon icon={FileText} tone="blue" />}
      collapsible
      summary={terms ? `${terms.split(/\s+/).length} words` : "None"}
      onCancel={() => setMessage(terms)}
      onSave={() => saveInvoiceTerms(id, message)}
      view={<p className="max-h-96 overflow-y-auto whitespace-pre-wrap text-sm text-ink">{terms || "—"}</p>}
    >
      <textarea className={inlineArea} value={message} onChange={(e) => setMessage(e.target.value)} />
    </InlineEditCard>
  );
}
