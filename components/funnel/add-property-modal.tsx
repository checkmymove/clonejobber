"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Trash2, X } from "lucide-react";
import { COUNTRIES } from "@/components/requests/new-client-modal";
import {
  createClientProperty,
  createPropertyCustomField,
  loadPropertyCustomFields,
  type NewPropertyContact,
  type PropertyCustomField,
} from "@/lib/clients/actions";
import type { ClientPropertyOption } from "@/lib/clients/queries";

const line = "border-[#d5dde1]";
const ink = "text-[#042b3c]";
const group = `h-12 w-full border-0 bg-transparent px-3 text-[15px] ${ink} outline-none placeholder:text-[#667880]`;
const solo = `h-11 w-full rounded-lg border ${line} bg-white px-3 text-[15px] ${ink} outline-none placeholder:text-[#667880] focus:border-[#388623] focus:ring-2 focus:ring-[#388623]/20`;
const outlineBtn = `h-10 rounded-lg border ${line} bg-white px-4 text-[14px] font-bold text-[#388623] hover:bg-[#f2f8f0]`;
const TAX_RATES = ["20% VAT", "5% VAT", "0% Exempt"];
const TITLES = ["No title", "Mr.", "Ms.", "Mrs.", "Miss.", "Dr."];
const FIELD_TYPES: { value: PropertyCustomField["field_type"]; label: string }[] = [
  { value: "text", label: "Text" },
  { value: "numeric", label: "Numeric" },
  { value: "boolean", label: "True/False" },
];

/** Enter saves the dialog it was typed in, never the quote/job/invoice form around it. */
function enterSaves(save: () => void, close: () => void) {
  return (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") {
      e.preventDefault();
      save();
    }
    if (e.key === "Escape") close();
  };
}

function Shell({
  title,
  width,
  z,
  onClose,
  onKeyDown,
  children,
  footer,
}: {
  title: string;
  width: string;
  z: string;
  onClose: () => void;
  onKeyDown: (e: React.KeyboardEvent) => void;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <div
      className={`fixed inset-0 ${z} flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:items-center`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={onKeyDown}
    >
      <div className={`w-full ${width} overflow-hidden rounded-2xl bg-white shadow-2xl`}>
        <div className={`flex items-center justify-between border-b ${line} px-6 py-5`}>
          <h2 className={`text-[24px] font-extrabold ${ink}`}>{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-10 w-10 place-items-center rounded-xl hover:bg-[#f3f5f6]"
          >
            <X size={22} className={ink} />
          </button>
        </div>
        <div className="space-y-4 px-6 py-5">{children}</div>
        <div className={`flex justify-end gap-2 border-t ${line} px-6 py-4`}>{footer}</div>
      </div>
    </div>
  );
}

function FooterButtons({ pending, label, onCancel, onSave }: { pending: boolean; label: string; onCancel: () => void; onSave: () => void }) {
  return (
    <>
      <button
        type="button"
        onClick={onCancel}
        className={`h-11 rounded-lg border ${line} bg-white px-4 text-[15px] font-semibold ${ink} hover:bg-[#f7f8f8]`}
      >
        Cancel
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={onSave}
        className="h-11 rounded-lg bg-[#388623] px-4 text-[15px] font-bold text-white hover:bg-[#2f7220] disabled:opacity-60"
      >
        {pending ? "Saving…" : label}
      </button>
    </>
  );
}

function ErrorText({ msg }: { msg?: string }) {
  return msg ? <p className="mt-1 text-[13px] font-semibold text-[#d34545]">{msg}</p> : null;
}

/** Collapsible grey panel, as Jobber's Property details / Property contacts. */
function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl bg-[#f6f5f2]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`flex w-full items-center justify-between px-4 py-4 text-left text-[15px] font-bold ${ink}`}
      >
        {title}
        {open ? <ChevronUp size={18} className="text-[#388623]" /> : <ChevronDown size={18} className="text-[#388623]" />}
      </button>
      {open ? <div className="space-y-3 px-4 pb-4">{children}</div> : null}
    </div>
  );
}

function NewCustomFieldModal({ onClose, onSaved }: { onClose: () => void; onSaved: (f: PropertyCustomField) => void }) {
  const [name, setName] = useState("");
  const [fieldType, setFieldType] = useState<PropertyCustomField["field_type"]>("text");
  const [defaultValue, setDefaultValue] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  const save = async () => {
    if (pending) return;
    setPending(true);
    try {
      const res = await createPropertyCustomField({ name, fieldType, defaultValue });
      if (!res.ok || !res.field) {
        setErrors(res.errors ?? { name: "Could not save the custom field." });
        return;
      }
      onSaved(res.field);
    } catch {
      setErrors({ name: "Could not save the custom field: the server returned an error." });
    } finally {
      setPending(false);
    }
  };

  return (
    <Shell
      title="New custom field"
      width="max-w-[520px]"
      z="z-[95]"
      onClose={onClose}
      onKeyDown={enterSaves(() => void save(), onClose)}
      footer={<FooterButtons pending={pending} label="Add Custom Field" onCancel={onClose} onSave={() => void save()} />}
    >
      <div>
        <p className="text-[12px] font-semibold uppercase tracking-wide text-[#5d6f78]">Applies to</p>
        <p className={`mt-1 text-[15px] font-semibold ${ink}`}>All properties</p>
      </div>
      <div>
        <input
          aria-label="Custom field name"
          placeholder="Custom field name"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={solo}
        />
        <ErrorText msg={errors.name} />
      </div>
      <label className="block">
        <span className="mb-1 block text-[13px] text-[#5d6f78]">Field type</span>
        <select
          value={fieldType}
          onChange={(e) => {
            setFieldType(e.target.value as PropertyCustomField["field_type"]);
            setDefaultValue("");
          }}
          className={solo}
        >
          {FIELD_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
        <ErrorText msg={errors.fieldType} />
      </label>
      <div>
        <span className="mb-1 block text-[13px] text-[#5d6f78]">Default value</span>
        {fieldType === "boolean" ? (
          <label className={`flex items-center gap-2 text-[15px] ${ink}`}>
            <input
              type="checkbox"
              checked={defaultValue === "true"}
              onChange={(e) => setDefaultValue(e.target.checked ? "true" : "false")}
              className="h-4 w-4 accent-[#388623]"
            />
            True
          </label>
        ) : (
          <input
            aria-label="Default value"
            inputMode={fieldType === "numeric" ? "decimal" : undefined}
            value={defaultValue}
            onChange={(e) => setDefaultValue(e.target.value)}
            className={solo}
          />
        )}
        <ErrorText msg={errors.defaultValue} />
      </div>
    </Shell>
  );
}

const emptyContact: NewPropertyContact = {
  title: "No title",
  firstName: "",
  lastName: "",
  role: "",
  phone: "",
  email: "",
  isBilling: false,
};

function AddContactModal({ onClose, onSaved }: { onClose: () => void; onSaved: (c: NewPropertyContact) => void }) {
  const [c, setC] = useState<NewPropertyContact>(emptyContact);
  const [error, setError] = useState("");
  const patch = (p: Partial<NewPropertyContact>) => setC((prev) => ({ ...prev, ...p }));
  const save = () => {
    if (!c.firstName.trim() && !c.lastName.trim()) return setError("Enter the contact's first or last name");
    if (c.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email.trim())) return setError("Enter a valid email");
    onSaved(c);
  };
  return (
    <Shell
      title="Add contact"
      width="max-w-[560px]"
      z="z-[95]"
      onClose={onClose}
      onKeyDown={enterSaves(save, onClose)}
      footer={<FooterButtons pending={false} label="Add Contact" onCancel={onClose} onSave={save} />}
    >
      <p className={`text-[15px] font-bold ${ink}`}>Details</p>
      <div className={`overflow-hidden rounded-xl border ${line}`}>
        <div className={`grid grid-cols-[120px_1fr_1fr] border-b ${line}`}>
          <label className={`flex flex-col justify-center border-r ${line} px-3`}>
            <span className="text-[12px] leading-none text-[#667880]">Title</span>
            <select
              aria-label="Title"
              value={c.title}
              onChange={(e) => patch({ title: e.target.value })}
              className={`mt-0.5 bg-transparent text-[14px] outline-none ${ink}`}
            >
              {TITLES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <input
            aria-label="First name"
            placeholder="First name"
            autoFocus
            value={c.firstName}
            onChange={(e) => patch({ firstName: e.target.value })}
            className={`${group} border-r ${line}`}
          />
          <input
            aria-label="Last name"
            placeholder="Last name"
            value={c.lastName}
            onChange={(e) => patch({ lastName: e.target.value })}
            className={group}
          />
        </div>
        <input
          aria-label="Role"
          placeholder="Role (e.g. tenant, concierge)"
          value={c.role}
          onChange={(e) => patch({ role: e.target.value })}
          className={group}
        />
      </div>
      <label className={`flex items-center gap-2 text-[14px] ${ink}`}>
        <input
          type="checkbox"
          checked={c.isBilling}
          onChange={(e) => patch({ isBilling: e.target.checked })}
          className="h-4 w-4 accent-[#388623]"
        />
        Set as billing contact
      </label>
      <p className={`text-[15px] font-bold ${ink}`}>Communication</p>
      <input
        aria-label="Phone number"
        placeholder="Phone number"
        type="tel"
        value={c.phone}
        onChange={(e) => patch({ phone: e.target.value })}
        className={solo}
      />
      <input
        aria-label="Email"
        placeholder="Email"
        type="email"
        value={c.email}
        onChange={(e) => patch({ email: e.target.value })}
        className={solo}
      />
      <ErrorText msg={error} />
    </Shell>
  );
}

function contactName(c: NewPropertyContact) {
  return [c.title !== "No title" ? c.title : "", c.firstName, c.lastName].filter(Boolean).join(" ");
}

/** Jobber's "Add property" dialog: saves a property on the client and hands it back. */
export function AddPropertyModal({
  clientId,
  onClose,
  onSaved,
}: {
  clientId: string;
  onClose: () => void;
  onSaved: (property: ClientPropertyOption) => void;
}) {
  const [name, setName] = useState("");
  const [street1, setStreet1] = useState("");
  const [street2, setStreet2] = useState("");
  const [city, setCity] = useState("");
  const [county, setCounty] = useState("");
  const [postcode, setPostcode] = useState("");
  const [country, setCountry] = useState("United Kingdom");
  const [taxRate, setTaxRate] = useState("");
  const [details, setDetails] = useState("");
  const [fields, setFields] = useState<PropertyCustomField[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [contacts, setContacts] = useState<NewPropertyContact[]>([]);
  const [addingField, setAddingField] = useState(false);
  const [addingContact, setAddingContact] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  const addField = (f: PropertyCustomField) => {
    setFields((prev) => [...prev, f]);
    setValues((prev) => ({ ...prev, [f.id]: f.default_value }));
  };

  useEffect(() => {
    let live = true;
    loadPropertyCustomFields()
      .then((list) => {
        if (!live) return;
        setFields(list);
        setValues(Object.fromEntries(list.map((f) => [f.id, f.default_value])));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  const save = async () => {
    if (pending) return;
    setPending(true);
    setMessage("");
    try {
      const res = await createClientProperty(clientId, {
        name,
        street1,
        street2,
        city,
        county,
        postcode,
        country,
        taxRate,
        details,
        customFields: values,
        contacts,
      });
      if (!res.ok || !res.property) {
        setErrors(res.errors ?? {});
        setMessage(res.message ?? "Could not save the property.");
        return;
      }
      onSaved(res.property);
    } catch {
      setMessage("Could not save the property: the server returned an error. Try again.");
    } finally {
      setPending(false);
    }
  };

  const err = (key: string) =>
    errors[key] ? <p className="px-3 pb-1.5 text-[13px] font-semibold text-[#d34545]">{errors[key]}</p> : null;
  const nested = addingField || addingContact;

  return (
    <>
      <Shell
        title="Add property"
        width="max-w-[680px]"
        z="z-[80]"
        onClose={onClose}
        onKeyDown={nested ? (e) => e.stopPropagation() : enterSaves(() => void save(), onClose)}
        footer={<FooterButtons pending={pending} label="Add Property" onCancel={onClose} onSave={() => void save()} />}
      >
        <div className={`overflow-hidden rounded-xl border ${line} bg-white`}>
          <input
            aria-label="Property name"
            placeholder="Property name"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={group}
          />
          {err("name")}
        </div>
        <div className={`overflow-hidden rounded-xl border ${line} bg-white`}>
          <div className={`border-b ${line}`}>
            <input aria-label="Street 1" placeholder="Street 1" value={street1} onChange={(e) => setStreet1(e.target.value)} className={group} />
            {err("street1")}
          </div>
          <div className={`border-b ${line}`}>
            <input aria-label="Street 2" placeholder="Street 2" value={street2} onChange={(e) => setStreet2(e.target.value)} className={group} />
            {err("street2")}
          </div>
          <div className={`grid grid-cols-2 border-b ${line}`}>
            <div className={`border-r ${line}`}>
              <input aria-label="City" placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} className={group} />
              {err("city")}
            </div>
            <div>
              <input aria-label="County" placeholder="County" value={county} onChange={(e) => setCounty(e.target.value)} className={group} />
              {err("county")}
            </div>
          </div>
          <div className="grid grid-cols-2">
            <div className={`border-r ${line}`}>
              <input aria-label="Postal code" placeholder="Postal code" value={postcode} onChange={(e) => setPostcode(e.target.value)} className={group} />
              {err("postcode")}
            </div>
            <label className="flex h-12 min-w-0 items-center gap-1 pr-2">
              <span className="min-w-0 flex-1 px-3">
                <span className="block text-[12px] leading-none text-[#667880]">Country</span>
                <select
                  aria-label="Country"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className={`mt-0.5 block h-5 w-full appearance-none truncate bg-transparent text-[14px] leading-5 outline-none ${ink}`}
                >
                  {COUNTRIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </span>
              <ChevronDown size={18} className={ink} aria-hidden />
            </label>
          </div>
        </div>

        <div className="relative">
          <select
            aria-label="Search tax rate"
            value={taxRate}
            onChange={(e) => setTaxRate(e.target.value)}
            className={`${solo} appearance-none pr-10 ${taxRate ? "" : "text-[#667880]"}`}
          >
            <option value="">Search tax rate</option>
            {TAX_RATES.map((rate) => (
              <option key={rate} value={rate}>
                {rate}
              </option>
            ))}
          </select>
          <ChevronDown size={16} className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 ${ink}`} />
        </div>

        <Panel title="Property details">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[13px] text-[#5d6f78]">Create custom fields to track additional details</p>
            <button type="button" onClick={() => setAddingField(true)} className={outlineBtn}>
              Add Custom Field
            </button>
          </div>
          <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[200px_1fr]">
            <span className={`text-[14px] ${ink}`}>Collection Address Details</span>
            <input
              aria-label="Collection Address Details"
              placeholder="Access, parking, which door…"
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              className={solo}
            />
          </div>
          {err("details")}
          {fields.map((f) => (
            <div key={f.id} className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[200px_1fr]">
              <span className={`text-[14px] ${ink}`}>{f.name}</span>
              {f.field_type === "boolean" ? (
                <label className={`flex items-center gap-2 text-[14px] ${ink}`}>
                  <input
                    type="checkbox"
                    checked={values[f.id] === "true"}
                    onChange={(e) => setValues((v) => ({ ...v, [f.id]: e.target.checked ? "true" : "false" }))}
                    className="h-4 w-4 accent-[#388623]"
                  />
                  {values[f.id] === "true" ? "True" : "False"}
                </label>
              ) : (
                <input
                  aria-label={f.name}
                  inputMode={f.field_type === "numeric" ? "decimal" : undefined}
                  value={values[f.id] ?? ""}
                  onChange={(e) => setValues((v) => ({ ...v, [f.id]: e.target.value }))}
                  className={solo}
                />
              )}
            </div>
          ))}
        </Panel>

        <Panel title="Property contacts">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[13px] text-[#5d6f78]">For contacts with access limited to this property, e.g., tenants.</p>
            <button type="button" onClick={() => setAddingContact(true)} className={outlineBtn}>
              Add Contact
            </button>
          </div>
          {contacts.map((c, i) => (
            <div key={i} className={`flex items-start justify-between gap-3 rounded-lg border ${line} bg-white px-3 py-2.5`}>
              <div className="min-w-0 text-[14px]">
                <p className={`font-bold ${ink}`}>
                  {contactName(c)}
                  {c.role ? <span className="font-normal text-[#5d6f78]"> · {c.role}</span> : null}
                  {c.isBilling ? (
                    <span className="ml-2 rounded-full bg-[#e7f0e2] px-2 py-0.5 text-[11px] font-semibold text-[#2f5b25]">
                      Billing
                    </span>
                  ) : null}
                </p>
                <p className="truncate text-[#5d6f78]">{[c.phone, c.email].filter(Boolean).join(" · ") || "No phone or email"}</p>
                {errors[`contacts.${i}`] ? (
                  <p className="text-[13px] font-semibold text-[#d34545]">{errors[`contacts.${i}`]}</p>
                ) : null}
              </div>
              <button
                type="button"
                aria-label={`Remove ${contactName(c)}`}
                onClick={() => setContacts((list) => list.filter((_, j) => j !== i))}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[#5d6f78] hover:bg-[#f3f5f6]"
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </Panel>

        {message ? <p className="text-sm font-semibold text-[#d34545]">{message}</p> : null}
      </Shell>

      {addingField ? (
        <NewCustomFieldModal
          onClose={() => setAddingField(false)}
          onSaved={(f) => {
            addField(f);
            setAddingField(false);
          }}
        />
      ) : null}
      {addingContact ? (
        <AddContactModal
          onClose={() => setAddingContact(false)}
          onSaved={(c) => {
            setContacts((list) => [...list, c]);
            setAddingContact(false);
          }}
        />
      ) : null}
    </>
  );
}
