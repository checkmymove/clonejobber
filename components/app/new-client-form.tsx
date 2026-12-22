"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ErrorText, Field, attempt, inputClass, outlineButton, primaryButton } from "@/components/app/ui";
import { createClientQuick, type QuickClient } from "@/lib/clients/crm-actions";

const TITLES = ["No title", "Mr", "Mrs", "Ms", "Miss", "Dr"];
const EMPTY = {
  title: "No title", firstName: "", lastName: "", companyName: "", phone: "", email: "", leadSourceId: "",
  street1: "", street2: "", city: "", county: "", postcode: "", country: "United Kingdom",
};

export function NewClientForm() {
  const router = useRouter();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [existing, setExisting] = useState<QuickClient | null>(null);
  const [pending, startTransition] = useTransition();
  const text = (key: keyof typeof EMPTY, label: string, props: React.ComponentProps<"input"> = {}) => (
    <Field label={label} error={errors[key]}>
      <input {...props} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className={inputClass} />
    </Field>
  );

  const save = (onExisting: "ask" | "create") =>
    startTransition(async () => {
      const result = await attempt(() => createClientQuick(form, onExisting));
      setErrors("errors" in result ? result.errors ?? {} : {});
      if (result.ok && "client" in result && result.client) {
        router.replace(`/app/clients/${result.client.id}`);
        return;
      }
      setExisting("existing" in result ? result.existing ?? null : null);
      setMessage(result.message ?? null);
    });

  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save("ask"); }}>
      <Field label="Title">
        <select value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputClass}>
          {TITLES.map((t) => <option key={t}>{t}</option>)}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        {text("firstName", "First name", { autoComplete: "off" })}
        {text("lastName", "Last name", { autoComplete: "off" })}
      </div>
      {text("companyName", "Company (optional)")}
      {text("phone", "Phone", { type: "tel" })}
      {text("email", "Email", { type: "email", autoCapitalize: "none" })}
      {text("street1", "Address (optional)")}
      <div className="grid grid-cols-2 gap-2">
        {text("city", "City")}
        {text("postcode", "Postcode", { autoCapitalize: "characters" })}
      </div>
      {existing ? (
        <div className="space-y-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
          <p className="font-bold">{existing.first_name} {existing.last_name} already uses this email.</p>
          <Link href={`/app/clients/${existing.id}`} className={outlineButton}>Open that client</Link>
          <button type="button" disabled={pending} onClick={() => save("create")} className={outlineButton}>Add as a separate client</button>
        </div>
      ) : null}
      <ErrorText>{message}</ErrorText>
      <button type="submit" disabled={pending} className={primaryButton}>{pending ? "Saving…" : "Save client"}</button>
    </form>
  );
}
