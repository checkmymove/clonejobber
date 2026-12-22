-- Job To Go · 0037 · Field app: notes with photos, written by the team on a visit.

create table if not exists visit_notes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  job_id uuid not null references jobs (id) on delete cascade,
  -- Kept on the job if the visit is deleted.
  visit_id uuid references job_visits (id) on delete set null,
  member_id uuid references team_members (id) on delete set null,
  author_name text not null default '',
  content text not null default '' check (length(content) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists visit_notes_job_idx on visit_notes (job_id, created_at desc);

-- The photo is in the private "job-photos" bucket (storage_path), or in data when the
-- server has no storage key.
create table if not exists visit_note_photos (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references visit_notes (id) on delete cascade,
  file_name text not null default 'photo.jpg',
  mime_type text not null,
  file_size integer not null check (file_size > 0),
  storage_path text,
  data bytea,
  created_at timestamptz not null default now(),
  check (storage_path is not null or data is not null)
);
create index if not exists visit_note_photos_note_idx on visit_note_photos (note_id, created_at);

do $$
declare
  t text;
begin
  foreach t in array array['visit_notes', 'visit_note_photos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('drop policy if exists admin_all on public.%I', t);
    execute format(
      'create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- Private: no storage policy, so only the server's key reads or writes it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('job-photos', 'job-photos', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
