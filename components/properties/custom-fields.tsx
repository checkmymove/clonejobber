"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import {
  archivePropertyCustomField,
  createPropertyCustomField,
  updatePropertyCustomField,
} from "@/lib/properties/actions";
import {
  FIELD_TYPES,
  joinArea,
  splitArea,
  type CustomFieldType,
  type PropertyCustomField,
} from "@/lib/properties/custom-fields";
import { ErrorText, FooterButtons, Shell, enterSaves, ink, line, solo } from "@/components/properties/ui";

/** Length × width (+ unit) inputs, for Area fields. */
function AreaInputs({
  value,
  unit,
  onChange,
  label,
}: {
  value: string;
  unit: string;
  onChange: (v: string) => void;
  label: string;
}) {
  const [l, w] = splitArea(value);
  return (
    <div className="flex items-center gap-2">
      <input
        aria-label={`${label} length`}
        placeholder="Length"
        inputMode="decimal"
        value={l}
        onChange={(e) => onChange(joinArea(e.target.value, w))}
        className={`${solo} min-w-0 flex-1`}
      />
      <span className={`text-[15px] ${ink}`}>×</span>
      <input
        aria-label={`${label} width`}
        placeholder="Width"
        inputMode="decimal"
        value={w}
        onChange={(e) => onChange(joinArea(l, e.target.value))}
        className={`${solo} min-w-0 flex-1`}
      />
      {unit ? <span className="shrink-0 text-[14px] text-[#5d6f78]">{unit}</span> : null}
    </div>
  );
}

/** The value box of one custom field on a property, by type. */
export function CustomFieldValueInput({
  field,
  value,
  onChange,
}: {
  field: PropertyCustomField;
  value: string;
  onChange: (v: string) => void;
}) {
  switch (field.field_type) {
    case "boolean":
      return (
        <label className={`flex items-center gap-2 text-[14px] ${ink}`}>
          <input
            type="checkbox"
            checked={value === "true"}
            onChange={(e) => onChange(e.target.checked ? "true" : "false")}
            className="h-4 w-4 accent-[#388623]"
          />
          {value === "true" ? "True" : "False"}
        </label>
      );
    case "area":
      return <AreaInputs value={value} unit={field.unit} onChange={onChange} label={field.name} />;
    case "dropdown":
      return (
        <select aria-label={field.name} value={value} onChange={(e) => onChange(e.target.value)} className={solo}>
          <option value="">—</option>
          {field.options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      );
    default:
      return (
        <input
          aria-label={field.name}
          inputMode={field.field_type === "numeric" ? "decimal" : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={solo}
        />
      );
  }
}

/** New custom field / Edit custom field (Jobber: Applies to All properties; Update, Cancel, Archive). */
export function CustomFieldModal({
  field,
  archived = false,
  onClose,
  onSaved,
  onArchived,
}: {
  /** The field being edited; none for a new one. */
  field?: PropertyCustomField;
  archived?: boolean;
  onClose: () => void;
  onSaved: (f: PropertyCustomField) => void;
  onArchived?: (archived: boolean) => void;
}) {
  const [name, setName] = useState(field?.name ?? "");
  const [fieldType, setFieldType] = useState<CustomFieldType>(field?.field_type ?? "text");
  const [defaultValue, setDefaultValue] = useState(field?.default_value ?? "");
  const [options, setOptions] = useState<string[]>(field?.options?.length ? field.options : ["", ""]);
  const [unit, setUnit] = useState(field?.unit ?? "ft");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const example = FIELD_TYPES.find((t) => t.value === fieldType)?.example ?? "";

  const save = async () => {
    if (pending) return;
    setPending(true);
    setErrors({});
    try {
      const input = { name, fieldType, defaultValue, options, unit };
      const res = field ? await updatePropertyCustomField(field.id, input) : await createPropertyCustomField(input);
      if (!res.ok || !res.field) {
        setErrors(res.errors ?? { name: res.message ?? "Could not save the custom field." });
        return;
      }
      onSaved(res.field);
    } catch {
      setErrors({ name: "Could not save the custom field: the server returned an error." });
    } finally {
      setPending(false);
    }
  };

  const archive = async () => {
    if (!field || pending) return;
    setPending(true);
    try {
      const res = await archivePropertyCustomField(field.id, !archived);
      if (res.ok) onArchived?.(!archived);
      else setErrors({ name: res.message ?? "Could not archive the custom field." });
    } finally {
      setPending(false);
    }
  };

  return (
    <Shell
      title={field ? "Edit custom field" : "New custom field"}
      width="max-w-[560px]"
      z="z-[95]"
      onClose={onClose}
      onKeyDown={enterSaves(() => void save(), onClose)}
      footer={
        <>
          {field ? (
            <button
              type="button"
              onClick={() => void archive()}
              disabled={pending}
              className="mr-auto h-11 rounded-lg px-3 text-[15px] font-bold text-[#d34545] hover:bg-[#fdf0f0] disabled:opacity-60"
            >
              {archived ? "Unarchive" : "Archive"}
            </button>
          ) : null}
          <FooterButtons
            pending={pending}
            label={field ? "Update" : "Add Custom Field"}
            onCancel={onClose}
            onSave={() => void save()}
          />
        </>
      }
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
          aria-label="Field type"
          value={fieldType}
          onChange={(e) => {
            setFieldType(e.target.value as CustomFieldType);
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
        {example ? <p className="mt-1 text-[12.5px] text-[#5d6f78]">Example: {example}</p> : null}
      </label>

      {fieldType === "dropdown" ? (
        <div>
          <span className="mb-1 block text-[13px] text-[#5d6f78]">Options for dropdown</span>
          <div className="space-y-2">
            {options.map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className={`w-5 text-right text-[14px] ${ink}`}>{i + 1}.</span>
                <input
                  aria-label={`Option ${i + 1}`}
                  placeholder={i === 0 ? "Default option" : "Option"}
                  value={o}
                  onChange={(e) => setOptions((list) => list.map((x, j) => (j === i ? e.target.value : x)))}
                  className={solo}
                />
                <button
                  type="button"
                  aria-label={`Remove option ${i + 1}`}
                  disabled={options.length <= 1}
                  onClick={() => setOptions((list) => list.filter((_, j) => j !== i))}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[#5d6f78] hover:bg-[#f3f5f6] disabled:opacity-30"
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setOptions((list) => [...list, ""])}
            className="mt-2 inline-flex items-center gap-1.5 text-[14px] font-bold text-[#388623]"
          >
            <Plus size={16} strokeWidth={2.6} />
            Add Another Option
          </button>
          <ErrorText msg={errors.options} />
        </div>
      ) : (
        <div>
          <span className="mb-1 block text-[13px] text-[#5d6f78]">
            {fieldType === "area" ? "Default values" : "Default value"}
          </span>
          {fieldType === "area" ? (
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <AreaInputs value={defaultValue} unit="" onChange={setDefaultValue} label="Default" />
              </div>
              <input
                aria-label="Unit"
                placeholder="Unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className={`${solo.replace("w-full", "w-24")} shrink-0`}
              />
            </div>
          ) : (
            <CustomFieldValueInput
              field={{ id: "", name: "Default value", field_type: fieldType, default_value: "", options: [], unit: "" }}
              value={defaultValue}
              onChange={setDefaultValue}
            />
          )}
          <ErrorText msg={errors.defaultValue} />
        </div>
      )}
      <p className={`border-t ${line} pt-3 text-[12.5px] text-[#5d6f78]`}>
        All custom fields can be edited and reordered in Settings › Custom fields.
      </p>
    </Shell>
  );
}
