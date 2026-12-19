-- Job To Go · 0032 · Timesheets as in Jobber (observed 19 Dec 2026):
-- approval and payroll of logged hours, time not tied to a job ("General"),
-- each entry's history (started / stopped / edited), display settings, and
-- expenses a team member paid that the business reimburses with payroll.

-- --------------------------------------------------------------- time entries
-- Jobber TimeSheetEntry.timeSheetCategory: GENERAL when no job is chosen.
alter table time_entries add column if not exists category text not null default 'general';
alter table time_entries drop constraint if exists time_entries_category_check;
alter table time_entries add constraint time_entries_category_check
  check (category in ('general', 'travel', 'break', 'office'));

-- Jobber "Approve timesheets" and "Confirm payroll › Mark Paid".
alter table time_entries add column if not exists approved_at timestamptz;
alter table time_entries add column if not exists paid_at timestamptz;

create index if not exists time_entries_member_started_idx on time_entries (member_id, started_at);

-- ------------------------------------------------------------------- history
-- Jobber "Timesheet history" in the edit dialog: TimeSheetAuditEvent.
create table if not exists time_entry_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  entry_id uuid not null references time_entries (id) on delete cascade,
  event_type text not null check (event_type in ('start', 'stop', 'create', 'update', 'approve', 'paid')),
  actor text not null default '',
  -- {"duration": [old_seconds, new_seconds], "start": [old_iso, new_iso], ...}
  changes jsonb not null default '{}'::jsonb,
  performed_at timestamptz not null default now()
);
create index if not exists time_entry_events_entry_idx on time_entry_events (entry_id, performed_at);

alter table time_entry_events enable row level security;
revoke all on table public.time_entry_events from anon;
grant select, insert, update, delete on table public.time_entry_events to authenticated;
drop policy if exists admin_all on public.time_entry_events;
create policy admin_all on public.time_entry_events
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Who did it: the app sets jobtogo.actor in the transaction; otherwise the account owner.
create or replace function public.time_entry_actor(company uuid)
returns text
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('jobtogo.actor', true), ''),
    (select m.name from team_members m where m.company_id = company and m.role = 'owner' order by m.sort limit 1),
    'Admin'
  )
$$;

create or replace function public.log_time_entry_event()
returns trigger
language plpgsql
as $$
declare
  member_name text;
  changes jsonb := '{}'::jsonb;
  old_seconds integer;
  new_seconds integer;
begin
  select name into member_name from team_members where id = new.member_id;

  if tg_op = 'INSERT' then
    if new.ended_at is null then
      -- Clock in: the person started the timer.
      insert into time_entry_events (company_id, entry_id, event_type, actor, performed_at)
      values (new.company_id, new.id, 'start', coalesce(member_name, ''), new.started_at);
    else
      insert into time_entry_events (company_id, entry_id, event_type, actor, changes)
      values (new.company_id, new.id, 'create', public.time_entry_actor(new.company_id),
              jsonb_build_object('duration', jsonb_build_array(null,
                extract(epoch from (new.ended_at - new.started_at))::int)));
    end if;
    return new;
  end if;

  -- Clock out: only the end was set.
  if old.ended_at is null and new.ended_at is not null
     and old.started_at = new.started_at and old.member_id = new.member_id then
    insert into time_entry_events (company_id, entry_id, event_type, actor, changes)
    values (new.company_id, new.id, 'stop', coalesce(member_name, ''),
            jsonb_build_object('duration', jsonb_build_array(null,
              extract(epoch from (new.ended_at - new.started_at))::int)));
    return new;
  end if;

  if old.approved_at is null and new.approved_at is not null then
    insert into time_entry_events (company_id, entry_id, event_type, actor)
    values (new.company_id, new.id, 'approve', public.time_entry_actor(new.company_id));
  end if;
  if old.paid_at is null and new.paid_at is not null then
    insert into time_entry_events (company_id, entry_id, event_type, actor)
    values (new.company_id, new.id, 'paid', public.time_entry_actor(new.company_id));
  end if;

  old_seconds := case when old.ended_at is null then null
                      else extract(epoch from (old.ended_at - old.started_at))::int end;
  new_seconds := case when new.ended_at is null then null
                      else extract(epoch from (new.ended_at - new.started_at))::int end;
  if old_seconds is distinct from new_seconds then
    changes := changes || jsonb_build_object('duration', jsonb_build_array(old_seconds, new_seconds));
  end if;
  if old.started_at is distinct from new.started_at then
    changes := changes || jsonb_build_object('start', jsonb_build_array(old.started_at, new.started_at));
  end if;
  if old.member_id is distinct from new.member_id then
    changes := changes || jsonb_build_object('employee', jsonb_build_array(
      (select name from team_members where id = old.member_id), member_name));
  end if;
  if old.job_id is distinct from new.job_id or old.category is distinct from new.category then
    changes := changes || jsonb_build_object('job', jsonb_build_array(
      coalesce((select '#' || number from jobs where id = old.job_id), initcap(old.category)),
      coalesce((select '#' || number from jobs where id = new.job_id), initcap(new.category))));
  end if;
  if old.visit_id is distinct from new.visit_id then
    changes := changes || jsonb_build_object('visit', jsonb_build_array(
      (select to_char(visit_date, 'DD Mon') from job_visits where id = old.visit_id),
      (select to_char(visit_date, 'DD Mon') from job_visits where id = new.visit_id)));
  end if;
  if old.notes is distinct from new.notes then
    changes := changes || jsonb_build_object('notes', jsonb_build_array(old.notes, new.notes));
  end if;
  if old.hourly_rate is distinct from new.hourly_rate then
    changes := changes || jsonb_build_object('rate', jsonb_build_array(old.hourly_rate, new.hourly_rate));
  end if;
  if changes <> '{}'::jsonb then
    insert into time_entry_events (company_id, entry_id, event_type, actor, changes)
    values (new.company_id, new.id, 'update', public.time_entry_actor(new.company_id), changes);
  end if;
  return new;
end;
$$;

drop trigger if exists time_entries_log_event on time_entries;
create trigger time_entries_log_event
  after insert or update on time_entries
  for each row execute function public.log_time_entry_event();

-- ------------------------------------------------------------------ settings
-- Jobber Timesheets › Settings › Display: duration total format and pay period start day.
create table if not exists timesheet_settings (
  company_id uuid primary key references companies (id) on delete cascade,
  duration_format text not null default 'hours_minutes'
    check (duration_format in ('hours_minutes', 'decimal')),
  -- 0 = Sunday … 6 = Saturday (Jobber payrollPeriodStartDay; Moving London uses Monday).
  week_start_day integer not null default 1 check (week_start_day between 0 and 6),
  updated_at timestamptz not null default now()
);

alter table timesheet_settings enable row level security;
revoke all on table public.timesheet_settings from anon;
grant select, insert, update, delete on table public.timesheet_settings to authenticated;
drop policy if exists admin_all on public.timesheet_settings;
create policy admin_all on public.timesheet_settings
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ------------------------------------------------------------------ expenses
-- Jobber "Reimbursable job expenses": paid by a team member, settled with their payroll.
alter table expenses add column if not exists member_id uuid references team_members (id) on delete set null;
alter table expenses add column if not exists reimbursed_at timestamptz;
create index if not exists expenses_member_idx on expenses (member_id) where member_id is not null;
