"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ListPlus } from "lucide-react";
import { loadPropertyExtras, savePropertyExtras, type PropertyExtras } from "@/lib/properties/actions";
import type { PropertyContactInput } from "@/lib/properties/custom-fields";
import { ContactsEditor, FooterButtons, Panel, Shell, enterSaves, ink, outlineBtn } from "@/components/properties/ui";
import { CustomFieldModal, CustomFieldValueInput } from "@/components/properties/custom-fields";

/** Client page: edits the custom field values and the contacts of one saved property. */
export function PropertyExtrasButton({
  clientId,
  propertyId,
  address,
  className,
}: {
  clientId: string;
  propertyId: string;
  address: string;
  className?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<PropertyExtras | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [contacts, setContacts] = useState<PropertyContactInput[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [addingField, setAddingField] = useState(false);

  const show = async () => {
    setOpen(true);
    setData(null);
    setErrors({});
    setMessage("");
    try {
      const extras = await loadPropertyExtras(clientId, propertyId);
      if (!extras) {
        setMessage("Property not found.");
        return;
      }
      setData(extras);
      // Fields never set on this property start on their default, as on a new property.
      setValues(Object.fromEntries(extras.fields.map((f) => [f.id, extras.values[f.id] ?? f.default_value])));
      setContacts(extras.contacts);
    } catch {
      setMessage("Could not load this property. Try again.");
    }
  };

  const close = () => setOpen(false);

  const save = async () => {
    if (pending || !data) return;
    setPending(true);
    setMessage("");
    try {
      const res = await savePropertyExtras(clientId, propertyId, { values, contacts });
      if (!res.ok) {
        setErrors(res.errors ?? {});
        setMessage(res.message ?? "Could not save.");
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setMessage("Could not save: the server returned an error. Try again.");
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <button
        type="button"
        aria-label="Property details and contacts"
        title="Property details and contacts"
        onClick={() => void show()}
        className={className}
      >
        <ListPlus size={20} />
      </button>
      {open ? (
        <Shell
          title="Property details & contacts"
          width="max-w-[640px]"
          z="z-[80]"
          onClose={close}
          onKeyDown={enterSaves(() => void save(), close)}
          footer={<FooterButtons pending={pending} label="Save" onCancel={close} onSave={() => void save()} />}
        >
          <p className={`text-[15px] font-semibold ${ink}`}>{address}</p>
          {!data && !message ? <p className="text-sm text-[#667880]">Loading…</p> : null}
          {data ? (
            <>
              <Panel title="Property details" defaultOpen>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[13px] text-[#5d6f78]">Custom fields shown on every property</p>
                  <button type="button" onClick={() => setAddingField(true)} className={outlineBtn}>
                    Add Custom Field
                  </button>
                </div>
                {data.fields.length === 0 ? (
                  <p className="text-[13px] text-[#5d6f78]">No custom fields yet.</p>
                ) : null}
                {data.fields.map((f) => (
                  <div key={f.id} className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[200px_1fr]">
                    <span className={`text-[14px] ${ink}`}>{f.name}</span>
                    <div>
                      <CustomFieldValueInput
                        field={f}
                        value={values[f.id] ?? ""}
                        onChange={(v) => setValues((prev) => ({ ...prev, [f.id]: v }))}
                      />
                      {errors[`field.${f.id}`] ? (
                        <p className="mt-1 text-[13px] font-semibold text-[#d34545]">{errors[`field.${f.id}`]}</p>
                      ) : null}
                    </div>
                  </div>
                ))}
              </Panel>
              <Panel title="Property contacts" defaultOpen>
                <ContactsEditor contacts={contacts} onChange={setContacts} errors={errors} />
              </Panel>
            </>
          ) : null}
          {message ? <p className="text-sm font-semibold text-[#d34545]">{message}</p> : null}
        </Shell>
      ) : null}
      {addingField ? (
        <CustomFieldModal
          onClose={() => setAddingField(false)}
          onSaved={(f) => {
            setData((d) => (d ? { ...d, fields: [...d.fields, f] } : d));
            setValues((prev) => ({ ...prev, [f.id]: f.default_value }));
            setAddingField(false);
          }}
        />
      ) : null}
    </>
  );
}
