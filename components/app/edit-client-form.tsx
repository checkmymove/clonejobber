"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ErrorText, Field, attempt, inputClass, primaryButton } from "@/components/app/ui";
import { updateProfile } from "@/lib/clients/crm-actions";
import type { CrmClient } from "@/lib/clients/crm-queries";

const TITLES = ["No title", "Mr", "Mrs", "Ms", "Miss", "Dr"];
const STATUSES = [["lead", "Lead"], ["active", "Active"], ["inactive", "Inactive"], ["archived", "Archived"]];

/** The client's details. Terms, lead source and type are changed on the desktop and go back unchanged. */
export function EditClientForm({ client }: { client: CrmClient }) {
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const save = (form: FormData) =>
    startTransition(async () => {
      const result = await attempt(() => updateProfile(client.id, { ok: false }, form));
      const found = "errors" in result ? result.errors ?? {} : {};
      setErrors(found);
      setMessage(result.message ?? (result.ok ? null : Object.values(found)[0] ?? "Could not save."));
      if (!result.ok) return;
      router.replace(`/app/clients/${client.id}`);
      router.refresh();
    });
  const text = (name: string, label: string, value: string | null, props: React.ComponentProps<"input"> = {}) => (
    <Field label={label} error={errors[name]}>
      <input {...props} name={name} defaultValue={value ?? ""} className={inputClass} />
    </Field>
  );
  const titles = TITLES.includes(client.title) || !client.title ? TITLES : [client.title, ...TITLES];
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(new FormData(e.currentTarget)); }}>
      <input type="hidden" name="clientType" value={client.client_type} />
      <input type="hidden" name="paymentTerms" value={client.payment_terms} />
      <input type="hidden" name="paymentTermsCustom" value={client.payment_terms_custom ?? ""} />
      <input type="hidden" name="leadSourceId" value={client.lead_source_id ?? ""} />
      <Field label="Title" error={errors.title}>
        <select name="title" defaultValue={client.title || "No title"} className={inputClass}>{titles.map((t) => <option key={t}>{t}</option>)}</select>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        {text("firstName", "First name", client.first_name)}
        {text("lastName", "Last name", client.last_name)}
      </div>
      {text("companyName", "Company (optional)", client.company_name)}
      {text("phone", "Phone", client.phone, { type: "tel" })}
      {text("phoneMobile", "Mobile (optional)", client.phone_mobile, { type: "tel" })}
      {text("email", "Email", client.email, { type: "email", autoCapitalize: "none" })}
      <Field label="Status" error={errors.status}>
        <select name="status" defaultValue={client.status} className={inputClass}>{STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      </Field>
      <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-ink">
        <input type="checkbox" name="askForReview" defaultChecked={client.ask_for_review} className="h-5 w-5 accent-[#2f7d3b]" /> Ask for a review
      </label>
      <ErrorText>{message}</ErrorText>
      <button type="submit" disabled={pending} className={primaryButton}>{pending ? "Saving…" : "Save client"}</button>
    </form>
  );
}
