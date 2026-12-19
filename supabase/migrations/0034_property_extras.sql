-- Job To Go · 0034 · Jobber's "Add property" extras
-- Property name; custom fields that apply to all properties (Settings-like
-- definitions, value per property); contacts limited to one property
-- (tenants, concierge…). Tax rate already lives in client_addresses.tax_rate
-- and "Collection Address Details" in client_addresses.instructions.

alter table client_addresses
  add column if not exists name text not null default '',
  add column if not exists custom_fields jsonb not null default '{}'::jsonb;

-- ------------------------------------------------ property custom fields
create table if not exists property_custom_fields (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  name text not null,
  field_type text not null default 'text'
    check (field_type in ('text', 'numeric', 'boolean')),
  default_value text not null default '',
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists property_custom_fields_name_idx
  on property_custom_fields (company_id, lower(name));

alter table property_custom_fields enable row level security;
revoke all on table public.property_custom_fields from anon;
grant select, insert, update, delete on table public.property_custom_fields to authenticated;
drop policy if exists admin_all on public.property_custom_fields;
create policy admin_all on public.property_custom_fields
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ------------------------------------------------------ property contacts
create table if not exists property_contacts (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references client_addresses (id) on delete cascade,
  title text not null default '',
  first_name text not null default '',
  last_name text not null default '',
  role text not null default '',
  phone text not null default '',
  email text not null default '',
  is_billing boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists property_contacts_property_idx
  on property_contacts (property_id);

alter table property_contacts enable row level security;
revoke all on table public.property_contacts from anon;
grant select, insert, update, delete on table public.property_contacts to authenticated;
drop policy if exists admin_all on public.property_contacts;
create policy admin_all on public.property_contacts
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());
