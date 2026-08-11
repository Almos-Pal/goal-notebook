-- Goal Notebook schema (run in Supabase SQL Editor)
-- Maps to src/domain/types.ts + per-user ownership via auth.uid()

create extension if not exists "pgcrypto";

-- Profiles (1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  expo_push_token text,
  push_updated_at timestamptz,
  friend_invite_code text,
  friendship_boost_points integer not null default 0,
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', new.email)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- App settings (1 row per user; vision API key stays on-device only)
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  money_mode text not null default 'dry_run' check (money_mode in ('dry_run', 'live')),
  kill_switch boolean not null default true,
  stake_huf integer not null default 2500,
  persely_label text not null default 'OTP Persely',
  enable_debug_checks boolean not null default false,
  evening_reminders boolean not null default true,
  vision_provider text not null default 'gemini' check (vision_provider in ('openai', 'gemini')),
  updated_at timestamptz not null default now()
);

alter table public.user_settings enable row level security;

create policy "settings_select_own" on public.user_settings
  for select using (auth.uid() = user_id);
create policy "settings_insert_own" on public.user_settings
  for insert with check (auth.uid() = user_id);
create policy "settings_update_own" on public.user_settings
  for update using (auth.uid() = user_id);

-- Day plans
create table if not exists public.day_plans (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  plan_capture_id text,
  proof_capture_id text,
  enforced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, date)
);

create index if not exists day_plans_user_date_idx on public.day_plans (user_id, date desc);

alter table public.day_plans enable row level security;

create policy "day_plans_all_own" on public.day_plans
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Goals (embedded list per day)
create table if not exists public.goals (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  day_plan_id text not null references public.day_plans (id) on delete cascade,
  position integer not null check (position between 1 and 6),
  text text not null,
  status text not null default 'pending' check (status in ('pending', 'done', 'missed')),
  completed_at timestamptz,
  completed_via text check (completed_via is null or completed_via in ('proof', 'debug')),
  unique (day_plan_id, position)
);

create index if not exists goals_user_plan_idx on public.goals (user_id, day_plan_id);

alter table public.goals enable row level security;

create policy "goals_all_own" on public.goals
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Captures metadata + optional Storage path (signed URLs resolved in the app)
create table if not exists public.captures (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null check (type in ('plan', 'proof')),
  uri text not null,
  storage_path text,
  created_at timestamptz not null,
  raw_ocr_json text
);

alter table public.captures enable row level security;

create policy "captures_all_own" on public.captures
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Transfers / stake log
create table if not exists public.transfers (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  goal_id text not null,
  day_plan_id text not null,
  date date not null,
  amount integer not null,
  currency text not null default 'HUF',
  provider text not null check (provider in ('dry_run', 'persely')),
  provider_ref text not null,
  status text not null check (status in ('pending', 'succeeded', 'failed')),
  idempotency_key text not null,
  created_at timestamptz not null,
  unique (user_id, idempotency_key)
);

create index if not exists transfers_user_date_idx on public.transfers (user_id, date desc);

alter table public.transfers enable row level security;

create policy "transfers_all_own" on public.transfers
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Private bucket for plan/proof photos (also in migrations/20260808_push_storage.sql)
insert into storage.buckets (id, name, public)
values ('captures', 'captures', false)
on conflict (id) do nothing;

-- Friends (invite / poke / boost): see migrations/20260811_friends.sql
-- and docs/FRIENDS.md

