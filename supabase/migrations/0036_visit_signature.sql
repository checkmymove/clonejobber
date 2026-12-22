-- Job To Go · 0036 · Field app: customer signature on a visit and the exact time a clock stopped.

-- ------------------------------------------------------------- exact stop time
-- ended_at stays the paid time (rounded to the half hour by clock_out_at). stopped_at is
-- when the clock really stopped, shown as "Time on visit" in the app. Pay is not changed.
alter table time_entries add column if not exists stopped_at timestamptz;

create or replace function public.keep_exact_stop()
returns trigger
language plpgsql
as $$
begin
  if old.ended_at is null and new.ended_at is not null
     and new.started_at = old.started_at
     and new.ended_at = public.clock_out_at(old.started_at, now()) then
    new.stopped_at := now();
  elsif new.ended_at is distinct from old.ended_at or new.started_at is distinct from old.started_at then
    -- Corrected by hand: the entry's own times are the truth now.
    new.stopped_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists time_entries_exact_stop on time_entries;
create trigger time_entries_exact_stop
  before update on time_entries
  for each row execute function public.keep_exact_stop();

-- ------------------------------------------------------------------- signature
-- One checklist per visit: signed by the customer, or completed without it for a reason.
create table if not exists visit_signatures (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  job_id uuid not null references jobs (id) on delete cascade,
  -- Kept on the job if the visit is deleted.
  visit_id uuid references job_visits (id) on delete set null,
  image bytea,
  -- The words the customer agreed to, as shown when they signed.
  statement text not null default '',
  skip_reason text not null default '',
  collected_by uuid references team_members (id) on delete set null,
  collected_by_name text not null default '',
  collected_at timestamptz not null default now(),
  check (image is not null or length(trim(skip_reason)) > 0)
);
create unique index if not exists visit_signatures_visit_idx on visit_signatures (visit_id);
create index if not exists visit_signatures_job_idx on visit_signatures (job_id);

alter table visit_signatures enable row level security;
revoke all on table public.visit_signatures from anon;
grant select, insert, update, delete on table public.visit_signatures to authenticated;
drop policy if exists admin_all on public.visit_signatures;
create policy admin_all on public.visit_signatures
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());
