// Property custom fields (Jobber's Settings › Custom fields › Property custom fields).
// Pure helpers shared by the server actions and the dialogs.

export type CustomFieldType = "text" | "numeric" | "boolean" | "area" | "dropdown";

export type PropertyCustomField = {
  id: string;
  name: string;
  field_type: CustomFieldType;
  /** text/numeric: the value; boolean: "true"/"false"; area: "<length>x<width>"; dropdown: an option. */
  default_value: string;
  /** Dropdown options, in order (the first is the default). */
  options: string[];
  /** Area unit ("ft", "m"…). */
  unit: string;
};

export const FIELD_TYPES: { value: CustomFieldType; label: string; example: string }[] = [
  { value: "text", label: "Text", example: "Serial Number: 54A17-HEX" },
  { value: "numeric", label: "Numeric", example: "Number of floors: 3" },
  { value: "boolean", label: "True/False", example: "Has a lift: True" },
  { value: "area", label: "Area (length x width)", example: "Yard size: 50 × 75 ft" },
  { value: "dropdown", label: "Dropdown", example: "Work type: Commercial" },
];

export function isFieldType(v: string): v is CustomFieldType {
  return FIELD_TYPES.some((t) => t.value === v);
}

const NUMBER = /^-?\d+(\.\d+)?$/;

const AREA = /^\s*(-?\d+(?:\.\d+)?)?\s*x\s*(-?\d+(?:\.\d+)?)?\s*$/i;

/** "50x75" → ["50", "75"]; anything else → ["", ""]. */
export function splitArea(value: string): [string, string] {
  const m = value.match(AREA);
  return m ? [m[1] ?? "", m[2] ?? ""] : ["", ""];
}

export function joinArea(length: string, width: string): string {
  const l = length.trim();
  const w = width.trim();
  return l || w ? `${l}x${w}` : "";
}

/**
 * Cleans a value typed for a field. Returns null when it can't be kept
 * (a number that isn't one, an option the dropdown doesn't have…).
 */
export function normalizeCustomValue(def: Pick<PropertyCustomField, "field_type" | "options">, raw: unknown): string | null {
  const value = String(raw ?? "").trim().slice(0, 500);
  switch (def.field_type) {
    case "boolean":
      return value === "true" ? "true" : "false";
    case "numeric":
      return value === "" ? "" : NUMBER.test(value) ? value : null;
    case "area": {
      if (!value) return "";
      if (!AREA.test(value)) return null;
      const [l, w] = splitArea(value);
      return joinArea(l, w);
    }
    case "dropdown":
      return value === "" || def.options.includes(value) ? value : null;
    default:
      return value;
  }
}

/** How a value reads on the client page and in Settings. */
export function formatCustomValue(def: Pick<PropertyCustomField, "field_type" | "unit">, value: string): string {
  if (def.field_type === "boolean") return value === "true" ? "Yes" : "No";
  if (def.field_type === "area") {
    const [l, w] = splitArea(value);
    if (!l && !w) return "";
    return `${l || "0"} × ${w || "0"}${def.unit ? ` ${def.unit}` : ""}`;
  }
  return value;
}

/** Settings line: "Stores a text value (default: "…")". */
export function describeField(def: PropertyCustomField): string {
  const shown = formatCustomValue(def, def.default_value);
  switch (def.field_type) {
    case "numeric":
      return `Stores a number${shown ? ` (default: ${shown})` : ""}`;
    case "boolean":
      return `Stores true or false (default: ${def.default_value === "true" ? "true" : "false"})`;
    case "area":
      return `Stores length × width${def.unit ? ` in ${def.unit}` : ""}${shown ? ` (default: ${shown})` : ""}`;
    case "dropdown":
      return `One of: ${def.options.join(", ")}${def.options[0] ? ` (default: ${def.options[0]})` : ""}`;
    default:
      return `Stores a text value${shown ? ` (default: "${shown}")` : ""}`;
  }
}

export type CustomFieldInput = {
  name: string;
  fieldType: string;
  defaultValue: string;
  options?: string[];
  unit?: string;
};

/** Validates a field definition (New custom field / Edit). */
export function validateCustomField(input: CustomFieldInput): {
  errors: Record<string, string>;
  clean: { name: string; type: CustomFieldType; defaultValue: string; options: string[]; unit: string } | null;
} {
  const errors: Record<string, string> = {};
  const name = input.name.trim();
  if (!name || name.length > 80) errors.name = "Custom field name is required";
  if (!isFieldType(input.fieldType)) {
    errors.fieldType = "Choose a field type";
    return { errors, clean: null };
  }
  const type = input.fieldType;
  let options: string[] = [];
  let unit = "";
  if (type === "dropdown") {
    options = (input.options ?? []).map((o) => o.trim()).filter(Boolean);
    if (options.length === 0) errors.options = "Add at least one option";
    else if (options.length > 50) errors.options = "Up to 50 options";
    else if (new Set(options.map((o) => o.toLowerCase())).size !== options.length)
      errors.options = "Options must be different";
    else if (options.some((o) => o.length > 80)) errors.options = "Options are too long";
  }
  if (type === "area") {
    unit = (input.unit ?? "").trim().slice(0, 20);
  }
  const def = normalizeCustomValue(
    { field_type: type, options },
    type === "dropdown" ? options[0] ?? "" : input.defaultValue,
  );
  if (def === null) errors.defaultValue = type === "area" ? "Length and width must be numbers" : "Enter a number";
  return {
    errors,
    clean: Object.keys(errors).length ? null : { name, type, defaultValue: def ?? "", options, unit },
  };
}

export type PropertyContactInput = {
  title: string;
  firstName: string;
  lastName: string;
  role: string;
  phone: string;
  email: string;
  isBilling: boolean;
};

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Validates the property contacts of the Add property / Edit details dialogs. */
export function cleanPropertyContacts(list: PropertyContactInput[] | undefined): {
  contacts: PropertyContactInput[];
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  const contacts = (list ?? []).slice(0, 20).map((c) => ({
    title: String(c.title ?? "").trim().slice(0, 20),
    firstName: String(c.firstName ?? "").trim(),
    lastName: String(c.lastName ?? "").trim(),
    role: String(c.role ?? "").trim(),
    phone: String(c.phone ?? "").trim(),
    email: String(c.email ?? "").trim(),
    isBilling: Boolean(c.isBilling),
  }));
  contacts.forEach((c, i) => {
    if (!c.firstName && !c.lastName) errors[`contacts.${i}`] = "Each contact needs a name";
    else if (c.email && !EMAIL_OK.test(c.email)) errors[`contacts.${i}`] = `Check the email of ${c.firstName || c.lastName}`;
    else if ([c.firstName, c.lastName, c.role, c.phone, c.email].some((x) => x.length > 120))
      errors[`contacts.${i}`] = "Contact details are too long";
  });
  return { contacts, errors };
}
