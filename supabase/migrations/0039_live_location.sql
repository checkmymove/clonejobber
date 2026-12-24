-- Job To Go · 0039 · Profile photos and live location of the team.

-- Small square JPEG made on the phone, so it lives in the row and not in a bucket.
create table if not exists member_photos (
  member_id uuid primary key references team_members (id) on delete cascade,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  data bytea not null check (octet_length(data) between 1 and 400000),
  updated_at timestamptz not null default now()
);

-- One row per person: only the latest position is kept, never a history. Positions are
-- accepted between sharing_since and sharing_until, which only the person can set.
create table if not exists member_locations (
  member_id uuid primary key references team_members (id) on delete cascade,
  -- Identifies the phone's tracking app (Traccar Client), which has no login.
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  tracker_seen_at timestamptz,
  sharing_since timestamptz,
  sharing_until timestamptz,
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  accuracy real,
  -- Metres per second.
  speed real,
  -- When the phone was there, and when it last said it still is.
  fixed_at timestamptz,
  seen_at timestamptz
);

do $$
declare
  t text;
begin
  foreach t in array array['member_photos', 'member_locations'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('drop policy if exists admin_all on public.%I', t);
    execute format(
      'create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;
