"use client";

import { useCallback, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MapPin, Pencil } from "lucide-react";
import { ErrorText, Field, Sheet, areaClass, attempt, inputClass, outlineButton, primaryButton } from "@/components/app/ui";
import { addProperty, updateProperty } from "@/lib/clients/crm-actions";
import type { Property } from "@/lib/clients/crm-queries";

/** Adds a property to the client, or changes one. What this sheet doesn't show goes back unchanged. */
export function EditProperty({ clientId, property }: { clientId: string; property?: Property }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const close = useCallback(() => {
    setOpen(false);
    setErrors({});
    setMessage(null);
  }, []);
  const save = (form: FormData) =>
    startTransition(async () => {
      const result = await attempt(() =>
        property ? updateProperty(clientId, property.id, { ok: false }, form) : addProperty(clientId, { ok: false }, form),
      );
      setErrors("errors" in result ? result.errors ?? {} : {});
      setMessage(result.message ?? null);
      if (!result.ok) return;
      close();
      router.refresh();
    });
  const known = (value?: string | null) => (value && value !== "\u2014" ? value : "");
  const text = (name: string, label: string, value?: string | null) => (
    <Field label={label} error={errors[name]}>
      <input name={name} defaultValue={known(value)} className={inputClass} />
    </Field>
  );
  return (
    <>
      {property ? (
        <button type="button" aria-label="Edit property" onClick={() => setOpen(true)} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-accent"><Pencil size={17} /></button>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className={outlineButton}><MapPin size={16} aria-hidden /> Add property</button>
      )}
      {open ? (
        <Sheet title={property ? "Edit property" : "Add property"} onClose={close}>
          {/* onSubmit, not action: React would empty the fields when the save is refused. */}
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(new FormData(e.currentTarget)); }}>
            {[["label", property?.label ?? "Other"], ["name", property?.name ?? ""], ["county", property?.county ?? ""], ["country", property?.country ?? "United Kingdom"], ["taxRate", property?.tax_rate ?? ""]].map(([k, v]) => (
              <input key={k} type="hidden" name={k} value={v} />
            ))}
            {property?.is_billing ? <input type="hidden" name="isBilling" value="on" /> : null}
            {text("addressLine", "Address", property?.address_line)}
            {text("street2", "Flat, floor or building (optional)", property?.street_2)}
            <div className="grid grid-cols-2 gap-2">
              {text("city", "City", property?.city)}
              {text("postcode", "Postcode", property?.postcode)}
            </div>
            <Field label="Instructions (optional)" error={errors.instructions}>
              <textarea name="instructions" defaultValue={property?.instructions} rows={3} className={areaClass} />
            </Field>
            <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-ink">
              <input type="checkbox" name="isPrimary" defaultChecked={property?.is_primary} className="h-5 w-5 accent-[#2f7d3b]" /> Main property
            </label>
            <ErrorText>{message}</ErrorText>
            <button type="submit" disabled={pending} className={primaryButton}>{pending ? "Saving…" : "Save property"}</button>
          </form>
        </Sheet>
      ) : null}
    </>
  );
}
