-- ============================================================
-- Tidewatch database — run this once in Supabase:
-- Dashboard → SQL Editor → New query → paste everything → Run
-- ============================================================

-- ---------- Profiles (one per account) ----------
create table if not exists public.profiles (
  id           uuid primary key references auth.users on delete cascade,
  display_name text,
  role         text not null default 'diver' check (role in ('diver', 'crew')),
  created_at   timestamptz not null default now()
);

-- Create a profile automatically when someone signs up
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Is the signed-in user a crew member?
create or replace function public.is_crew()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'crew');
$$;

-- ---------- Daily conditions (one row per day) ----------
create table if not exists public.conditions (
  day          date primary key,
  overall      text not null default 'good' check (overall in ('good', 'caution', 'no-dive')),
  water_temp   numeric check (water_temp between -2 and 40),
  visibility   numeric check (visibility between 0 and 60),
  current_kn   numeric check (current_kn between 0 and 10),
  current_note text check (char_length(current_note) <= 80),
  swell_m      numeric check (swell_m between 0 and 15),
  wind_note    text check (char_length(wind_note) <= 80),
  note         text check (char_length(note) <= 300),
  -- tide turning points, e.g. [{"time":"02:18","type":"high","height":2.0}, ...]
  tides        jsonb not null default '[]'::jsonb,
  updated_at   timestamptz not null default now(),
  updated_by   uuid references auth.users on delete set null
);

-- ---------- Dive sites ----------
create table if not exists public.sites (
  id          bigint generated always as identity primary key,
  name        text not null check (char_length(name) between 1 and 60),
  kind        text check (char_length(kind) <= 40),
  depth_range text check (char_length(depth_range) <= 20),
  level       text check (char_length(level) <= 30),
  status      text not null default 'open' check (status in ('open', 'caution', 'closed')),
  status_note text check (char_length(status_note) <= 60),
  sort        int not null default 0,
  updated_at  timestamptz not null default now()
);

-- ---------- Divers' personal logs ----------
create table if not exists public.dives (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  site_name   text not null check (char_length(site_name) between 1 and 60),
  dive_date   date not null,
  max_depth   numeric not null check (max_depth > 0 and max_depth <= 100),
  bottom_time int not null check (bottom_time between 1 and 300),
  water_temp  numeric check (water_temp between -2 and 40),
  notes       text check (char_length(notes) <= 1000),
  created_at  timestamptz not null default now()
);
create index if not exists dives_user_date on public.dives (user_id, dive_date desc);

-- ============================================================
-- Security: Row Level Security (who can read / change what)
-- ============================================================
alter table public.profiles   enable row level security;
alter table public.conditions enable row level security;
alter table public.sites      enable row level security;
alter table public.dives      enable row level security;

-- Profiles: you can see and rename yourself, but never change your own role
drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles
  for select to authenticated using (id = auth.uid());
drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from authenticated, anon;
grant update (display_name) on public.profiles to authenticated;

-- Conditions & sites: everyone can read, only crew can change
drop policy if exists "anyone reads conditions" on public.conditions;
create policy "anyone reads conditions" on public.conditions
  for select to anon, authenticated using (true);
drop policy if exists "crew writes conditions" on public.conditions;
create policy "crew writes conditions" on public.conditions
  for all to authenticated using (public.is_crew()) with check (public.is_crew());

drop policy if exists "anyone reads sites" on public.sites;
create policy "anyone reads sites" on public.sites
  for select to anon, authenticated using (true);
drop policy if exists "crew writes sites" on public.sites;
create policy "crew writes sites" on public.sites
  for all to authenticated using (public.is_crew()) with check (public.is_crew());

-- Dives: each diver sees and changes only their own
drop policy if exists "own dives" on public.dives;
create policy "own dives" on public.dives
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ============================================================
-- Starter dive sites (edit or delete them later from the crew page)
-- ============================================================
insert into public.sites (name, kind, depth_range, level, status, sort)
select * from (values
  ('Blue Hole',      'Wall',             '6–40 m',  'Advanced',   'open', 1),
  ('Turtle Garden',  'Reef',             '5–18 m',  'All levels', 'open', 2),
  ('The Drop',       'Drift',            '12–30 m', 'Advanced',   'open', 3),
  ('Manta Point',    'Cleaning station', '10–22 m', 'All levels', 'open', 4),
  ('Old Pier Wreck', 'Wreck',            '14–26 m', 'Advanced',   'open', 5)
) as v(name, kind, depth_range, level, status, sort)
where not exists (select 1 from public.sites);

-- ============================================================
-- To make someone crew (after they have signed up), run:
--   update public.profiles set role = 'crew'
--   where id = (select id from auth.users where email = 'their@email.com');
-- ============================================================
