-- EPL Invincibles: base schema.
-- Run once in the Supabase SQL editor of the shared "playpen" project.
-- Everything lives in schema `epl` so it does not touch other apps.
-- After running: Project Settings > API (Data API) > Exposed schemas: add `epl`.

create schema if not exists epl;

grant usage on schema epl to anon, authenticated, service_role;
alter default privileges in schema epl
  grant select, insert, update, delete on tables to anon, authenticated, service_role;
alter default privileges in schema epl
  grant usage, select on sequences to anon, authenticated, service_role;

-- One row per signed-in player.
create table if not exists epl.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 30),
  created_at timestamptz not null default now()
);

-- One row per simulated season ("run").
create table if not exists epl.runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  mode text not null default 'classic',
  seed text not null,
  host_season text not null,              -- e.g. '2003-04'
  formation text not null,                -- e.g. '4-4-2'
  squad jsonb not null,                   -- drafted XI + bench
  cup_choices jsonb not null default '{}',
  wins smallint not null default 0,
  draws smallint not null default 0,
  losses smallint not null default 0,
  goals_for smallint not null default 0,
  goals_against smallint not null default 0,
  points smallint generated always as (wins * 3 + draws) stored,
  unbeaten boolean generated always as (losses = 0 and wins + draws = 38) stored,
  verified boolean not null default false, -- set by server re-simulation
  created_at timestamptz not null default now()
);

create index if not exists runs_user_idx on epl.runs (user_id, created_at desc);
create index if not exists runs_leaderboard_idx on epl.runs (mode, points desc) where verified;

alter table epl.profiles enable row level security;
alter table epl.runs enable row level security;

-- Profiles: anyone can read display names; users edit only their own.
create policy "profiles are public" on epl.profiles
  for select using (true);
create policy "users insert own profile" on epl.profiles
  for insert with check (auth.uid() = id);
create policy "users update own profile" on epl.profiles
  for update using (auth.uid() = id);

-- Runs: anyone can read (leaderboards); users insert only their own.
-- No client update policy: only the server (service role) sets `verified`.
create policy "runs are public" on epl.runs
  for select using (true);
create policy "users insert own runs" on epl.runs
  for insert with check (auth.uid() = user_id and verified = false);

-- Existing tables need explicit grants (default privileges cover future ones).
grant select, insert, update, delete on all tables in schema epl to anon, authenticated, service_role;
