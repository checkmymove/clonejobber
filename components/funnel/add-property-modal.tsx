"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { COUNTRIES } from "@/components/requests/new-client-modal";
import { createClientProperty } from "@/lib/clients/actions";
import { loadPropertyCustomFields } from "@/lib/properties/actions";
import type { PropertyContactInput, PropertyCustomField } from "@/lib/properties/custom-fields";
import type { ClientPropertyOption } from "@/lib/clients/queries";
import {
  ContactsEditor,
  FooterButtons,
  Panel,
  Shell,
  enterSaves,
  group,
  ink,
  line,
  outlineBtn,
  solo,
} from "@/components/properties/ui";
import { CustomFieldModal, CustomFieldValueInput } from "@/components/properties/custom-fields";

const TAX_RATES = ["20% VAT", "5% VAT", "0% Exempt"];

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
  const [contacts, setContacts] = useState<PropertyContactInput[]>([]);
  const [addingField, setAddingField] = useState(false);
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

  return (
    <>
      <Shell
        title="Add property"
        width="max-w-[680px]"
        z="z-[80]"
        onClose={onClose}
        onKeyDown={enterSaves(() => void save(), onClose)}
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

        <Panel title="Property contacts">
          <ContactsEditor contacts={contacts} onChange={setContacts} errors={errors} />
        </Panel>

        {message ? <p className="text-sm font-semibold text-[#d34545]">{message}</p> : null}
      </Shell>

      {addingField ? (
        <CustomFieldModal
          onClose={() => setAddingField(false)}
          onSaved={(f) => {
            addField(f);
            setAddingField(false);
          }}
        />
      ) : null}
    </>
  );
}
