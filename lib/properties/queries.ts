import "server-only";
import { sql } from "@/lib/db";
import type { PropertyCustomField } from "@/lib/properties/custom-fields";

export type SettingsCustomField = PropertyCustomField & { archived: boolean; in_use: number };

/** Settings › Custom fields: every property field, active first in their order, then archived. */
export async function listPropertyCustomFieldsForSettings(companyId: string): Promise<SettingsCustomField[]> {
  return sql<SettingsCustomField[]>`
    select f.id, f.name, f.field_type, f.default_value, f.options, f.unit,
           f.archived_at is not null as archived,
           (select count(*)::int from client_addresses a where a.custom_fields ? f.id::text) as in_use
    from property_custom_fields f
    where f.company_id = ${companyId}
    order by f.archived_at nulls first, f.sort, f.created_at
  `;
}
