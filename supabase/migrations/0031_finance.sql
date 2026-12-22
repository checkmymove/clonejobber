-- Job To Go · 0031 · Finance: where money comes in (payment methods and accounts) and goes out
-- (fixed expenses, labour from timesheets, other costs).
--
-- Payment methods are fixed: bank transfer, credit/debit card, cash, cheque, PayPal and Stripe.
-- Bank transfer and card have accounts the business registers (its bank accounts, its card
-- terminals); each payment by one of those methods records the account the money went to.
-- Every migration file runs again on each `npm run migrate`, so this one is idempotent.

-- ------------------------------------------------------------ payment accounts
create table if not exists payment_accounts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  method text not null check (method in ('bank_transfer', 'card')),
  name text not null check (length(trim(name)) between 1 and 80),
  -- Bank or card provider shown in brackets: "Moving London Removals (Teya)".
  provider text not null default '' check (length(provider) <= 60),
  active boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, method, name)
);
create index if not exists payment_accounts_company_idx on payment_accounts (company_id, method, sort);

alter table payment_accounts enable row level security;
revoke all on table public.payment_accounts from anon;
grant select, insert, update, delete on table public.payment_accounts to authenticated;

drop policy if exists admin_all on public.payment_accounts;
create policy admin_all on public.payment_accounts
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Moving London's accounts, only while the company has none yet (so a later rename or
-- delete is not undone by the next migrate).
insert into payment_accounts (company_id, method, name, provider, sort)
select c.id, s.method, s.name, s.provider, s.sort
from companies c
cross join (values
  ('bank_transfer', 'ACD Removals', '', 1),
  ('bank_transfer', 'London Moving Transport', '', 2),
  ('bank_transfer', 'Moving London Removal', '', 3),
  ('card', 'Moving London Removals', 'Teya', 1),
  ('card', 'ACD Removals', 'Dojo', 2)
) as s(method, name, provider, sort)
where c.slug = 'moving-london'
  and not exists (select 1 from payment_accounts a where a.company_id = c.id)
on conflict (company_id, method, name) do nothing;

-- ------------------------------------------------------------------- payments
alter table payments drop constraint if exists payments_method_check;
alter table payments add constraint payments_method_check
  check (method in ('bank_transfer', 'card', 'cash', 'cheque', 'paypal', 'stripe', 'payment_link', 'other'));

-- A payment keeps its account: an account in use is archived, never deleted.
alter table payments
  add column if not exists account_id uuid references payment_accounts (id) on delete restrict;
create index if not exists payments_account_idx on payments (account_id);

-- ------------------------------------------------------------------- expenses
-- Fixed expenses (rent, insurance, software…) are told apart from the costs of the work.
-- Existing rows in fixed-cost categories start as fixed, once, when the column is added.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'expenses' and column_name = 'fixed'
  ) then
    alter table expenses add column fixed boolean not null default false;
    update expenses set fixed = true where category in ('insurance', 'office');
  end if;
end $$;

alter table expenses drop constraint if exists expenses_category_check;
alter table expenses add constraint expenses_category_check
  check (category in ('fuel', 'van_hire', 'materials', 'food', 'equipment', 'tolls_parking',
                      'insurance', 'marketing', 'subcontractors', 'office', 'rent',
                      'vehicle_finance', 'utilities', 'other'));

alter table expenses drop constraint if exists expenses_payment_method_check;
alter table expenses add constraint expenses_payment_method_check
  check (payment_method in ('card', 'bank_transfer', 'direct_debit', 'cash', 'other'));

create index if not exists expenses_company_fixed_idx on expenses (company_id, fixed, spent_on desc);
