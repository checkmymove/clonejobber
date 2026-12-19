-- Job To Go · 0035 · Property custom fields: Dropdown and Area, Archive
-- Jobber's field types: Text, Numeric, True/False, Area (length x width), Dropdown.
-- Dropdown keeps its options in order (the first is the default);
-- Area keeps its unit ("ft", "m"…), values are stored as "<length>x<width>".
-- Settings › Custom fields archives a field instead of deleting it, so the
-- values already on properties are kept.

alter table property_custom_fields drop constraint if exists property_custom_fields_field_type_check;
alter table property_custom_fields
  add constraint property_custom_fields_field_type_check
    check (field_type in ('text', 'numeric', 'boolean', 'area', 'dropdown'));

alter table property_custom_fields
  add column if not exists options jsonb not null default '[]'::jsonb,
  add column if not exists unit text not null default '',
  add column if not exists archived_at timestamptz;
