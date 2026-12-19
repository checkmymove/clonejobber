"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { sql } from "@/lib/db";
import { getCompanyId } from "@/lib/company";
import { isUuid } from "@/lib/funnel/validation";
import {
  cleanPropertyContacts,
  normalizeCustomValue,
  validateCustomField,
  type CustomFieldInput,
  type PropertyContactInput,
  type PropertyCustomField,
} from "@/lib/properties/custom-fields";

type Result = { ok: boolean; errors?: Record<string, string>; message?: string };

async function company(): Promise<string | null> {
  await requireAdmin();
  return getCompanyId();
}

async function fieldsFor(companyId: string, withArchived: boolean) {
  return sql<(PropertyCustomField & { archived: boolean })[]>`
    select id, name, field_type, default_value, options, unit, archived_at is not null as archived
    from property_custom_fields
    where company_id = ${companyId} and (${withArchived} or archived_at is null)
    order by archived_at nulls first, sort, created_at
  `;
}

/** Fields shown on every property (archived ones are left out). */
export async function loadPropertyCustomFields(): Promise<PropertyCustomField[]> {
  const companyId = await company();
  if (!companyId) return [];
  return fieldsFor(companyId, false);
}

/** "Add Custom Field": a field shown on every property. */
export async function createPropertyCustomField(
  input: CustomFieldInput,
): Promise<Result & { field?: PropertyCustomField }> {
  const companyId = await company();
  if (!companyId) return { ok: false, message: "Company not found." };
  const { errors, clean } = validateCustomField(input);
  if (!clean) return { ok: false, errors };
  const dup = await sql`
    select 1 from property_custom_fields where company_id = ${companyId} and lower(name) = lower(${clean.name})`;
  if (dup[0]) return { ok: false, errors: { name: "A custom field with this name already exists" } };
  const [field] = await sql<PropertyCustomField[]>`
    insert into property_custom_fields (company_id, name, field_type, default_value, options, unit, sort)
    values (${companyId}, ${clean.name}, ${clean.type}, ${clean.defaultValue}, ${sql.json(clean.options)},
            ${clean.unit},
            (select coalesce(max(sort), 0) + 1 from property_custom_fields where company_id = ${companyId}))
    returning id, name, field_type, default_value, options, unit
  `;
  revalidatePath("/configuracoes/custom-fields");
  return { ok: true, field };
}

/** Settings › Custom fields › Edit: rename, change type, options, unit or default. */
export async function updatePropertyCustomField(
  fieldId: string,
  input: CustomFieldInput,
): Promise<Result & { field?: PropertyCustomField }> {
  const companyId = await company();
  if (!companyId || !isUuid(fieldId)) return { ok: false, message: "Custom field not found." };
  const { errors, clean } = validateCustomField(input);
  if (!clean) return { ok: false, errors };
  const dup = await sql`
    select 1 from property_custom_fields
    where company_id = ${companyId} and lower(name) = lower(${clean.name}) and id <> ${fieldId}`;
  if (dup[0]) return { ok: false, errors: { name: "A custom field with this name already exists" } };
  const rows = await sql<PropertyCustomField[]>`
    update property_custom_fields set
      name = ${clean.name}, field_type = ${clean.type}, default_value = ${clean.defaultValue},
      options = ${sql.json(clean.options)}, unit = ${clean.unit}
    where id = ${fieldId} and company_id = ${companyId}
    returning id, name, field_type, default_value, options, unit
  `;
  if (!rows[0]) return { ok: false, message: "Custom field not found." };
  revalidatePath("/configuracoes/custom-fields");
  revalidatePath("/clientes", "layout");
  return { ok: true, field: rows[0] };
}

/** Archive hides the field from properties; the values already saved are kept and come back on unarchive. */
export async function archivePropertyCustomField(fieldId: string, archived: boolean): Promise<Result> {
  const companyId = await company();
  if (!companyId || !isUuid(fieldId)) return { ok: false, message: "Custom field not found." };
  await sql`
    update property_custom_fields
    set archived_at = case when ${archived} then now() else null end
    where id = ${fieldId} and company_id = ${companyId}
  `;
  revalidatePath("/configuracoes/custom-fields");
  revalidatePath("/clientes", "layout");
  return { ok: true };
}

/** Drag to reorder in Settings: the order the fields show on every property. */
export async function reorderPropertyCustomFields(ids: string[]): Promise<Result> {
  const companyId = await company();
  if (!companyId) return { ok: false, message: "Company not found." };
  const clean = ids.filter(isUuid).slice(0, 200);
  await sql.begin(async (tx) => {
    for (let i = 0; i < clean.length; i++) {
      await tx`update property_custom_fields set sort = ${i + 1} where id = ${clean[i]} and company_id = ${companyId}`;
    }
  });
  revalidatePath("/configuracoes/custom-fields");
  revalidatePath("/clientes", "layout");
  return { ok: true };
}

export type PropertyExtras = {
  fields: PropertyCustomField[];
  /** Field id → value saved on the property (fields never set fall back to their default in the dialog). */
  values: Record<string, string>;
  contacts: PropertyContactInput[];
};

async function ownedProperty(companyId: string, clientId: string, propertyId: string) {
  if (!isUuid(clientId) || !isUuid(propertyId)) return null;
  const rows = await sql<{ id: string; custom_fields: Record<string, string> }[]>`
    select a.id, a.custom_fields
    from client_addresses a join clients c on c.id = a.client_id
    where a.id = ${propertyId} and a.client_id = ${clientId} and c.company_id = ${companyId}
    limit 1
  `;
  return rows[0] ?? null;
}

/** The custom field values and contacts of one property, for its "Details & contacts" dialog. */
export async function loadPropertyExtras(clientId: string, propertyId: string): Promise<PropertyExtras | null> {
  const companyId = await company();
  if (!companyId) return null;
  const prop = await ownedProperty(companyId, clientId, propertyId);
  if (!prop) return null;
  const [fields, contacts] = await Promise.all([
    fieldsFor(companyId, false),
    sql<PropertyContactInput[]>`
      select title, first_name as "firstName", last_name as "lastName", role, phone, email,
             is_billing as "isBilling"
      from property_contacts where property_id = ${propertyId}
      order by created_at
    `,
  ]);
  return { fields, values: prop.custom_fields ?? {}, contacts };
}

/** Saves the custom field values and replaces the contacts of a property. */
export async function savePropertyExtras(
  clientId: string,
  propertyId: string,
  input: { values: Record<string, string>; contacts: PropertyContactInput[] },
): Promise<Result> {
  const companyId = await company();
  if (!companyId) return { ok: false, message: "Company not found." };
  const prop = await ownedProperty(companyId, clientId, propertyId);
  if (!prop) return { ok: false, message: "Property not found." };

  const { contacts, errors } = cleanPropertyContacts(input.contacts);
  // Archived fields keep their saved value; active ones take what was typed.
  const defs = await fieldsFor(companyId, true);
  const next: Record<string, string> = { ...(prop.custom_fields ?? {}) };
  for (const d of defs) {
    if (d.archived || !(d.id in (input.values ?? {}))) continue;
    const v = normalizeCustomValue(d, input.values[d.id]);
    if (v === null) errors[`field.${d.id}`] = d.field_type === "area" ? "Length and width must be numbers" : `Check ${d.name}`;
    else if (v === "") delete next[d.id];
    else next[d.id] = v;
  }
  if (Object.keys(errors).length) return { ok: false, errors, message: "Please review the highlighted fields." };

  await sql.begin(async (tx) => {
    await tx`update client_addresses set custom_fields = ${tx.json(next)} where id = ${propertyId}`;
    await tx`delete from property_contacts where property_id = ${propertyId}`;
    for (const c of contacts) {
      await tx`
        insert into property_contacts (property_id, title, first_name, last_name, role, phone, email, is_billing)
        values (${propertyId}, ${c.title}, ${c.firstName}, ${c.lastName}, ${c.role}, ${c.phone}, ${c.email}, ${c.isBilling})
      `;
    }
    await tx`
      insert into activity_log (company_id, actor, action, entity, entity_id, summary)
      values (${companyId}, 'admin', 'client.property_updated', 'client', ${clientId},
              'Property details and contacts updated')
    `;
  });
  revalidatePath(`/clientes/${clientId}`);
  return { ok: true };
}
