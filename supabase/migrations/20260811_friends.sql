-- Friends: invite codes, friendships, pokes, boost, visibility
-- Run in Supabase SQL Editor after base schema.sql

-- Profiles: invite + boost
alter table public.profiles
  add column if not exists friend_invite_code text,
  add column if not exists friendship_boost_points integer not null default 0;

create unique index if not exists profiles_friend_invite_code_uidx
  on public.profiles (friend_invite_code)
  where friend_invite_code is not null;

-- Settings: what friends see about today's goals
alter table public.user_settings
  add column if not exists friends_goal_visibility text not null default 'count_only'
    check (friends_goal_visibility in ('count_only', 'full_text'));

-- Friendships (ordered pair user_a < user_b)
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references auth.users (id) on delete cascade,
  user_b uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'blocked')),
  requested_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friendships_ordered check (user_a < user_b),
  constraint friendships_not_self check (user_a <> user_b),
  unique (user_a, user_b)
);

create index if not exists friendships_user_a_idx on public.friendships (user_a);
create index if not exists friendships_user_b_idx on public.friendships (user_b);

alter table public.friendships enable row level security;

create policy "friendships_select_participant" on public.friendships
  for select using (auth.uid() = user_a or auth.uid() = user_b);

create policy "friendships_update_participant" on public.friendships
  for update using (auth.uid() = user_a or auth.uid() = user_b);

-- Inserts go through security definer RPCs only
create policy "friendships_no_direct_insert" on public.friendships
  for insert with check (false);

-- Pokes
create table if not exists public.friend_pokes (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references auth.users (id) on delete cascade,
  to_user uuid not null references auth.users (id) on delete cascade,
  date date not null,
  created_at timestamptz not null default now(),
  boost_awarded_at timestamptz,
  constraint friend_pokes_not_self check (from_user <> to_user),
  unique (from_user, to_user, date)
);

create index if not exists friend_pokes_to_date_idx on public.friend_pokes (to_user, date);
create index if not exists friend_pokes_from_date_idx on public.friend_pokes (from_user, date);

alter table public.friend_pokes enable row level security;

create policy "friend_pokes_select_participant" on public.friend_pokes
  for select using (auth.uid() = from_user or auth.uid() = to_user);

create policy "friend_pokes_no_direct_write" on public.friend_pokes
  for insert with check (false);

-- Helpers
create or replace function public._friend_pair(u1 uuid, u2 uuid)
returns table (a uuid, b uuid)
language sql
immutable
as $$
  select least(u1, u2), greatest(u1, u2);
$$;

create or replace function public._budapest_today()
returns date
language sql
stable
as $$
  select (timezone('Europe/Budapest', now()))::date;
$$;

create or replace function public._are_friends(u1 uuid, u2 uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and f.user_a = least(u1, u2)
      and f.user_b = greatest(u1, u2)
  );
$$;

-- Ensure invite code for current user
create or replace function public.ensure_friend_invite_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  code text;
  attempt int := 0;
begin
  if uid is null then
    raise exception 'not_authenticated';
  end if;

  select friend_invite_code into code from public.profiles where id = uid;
  if code is not null then
    return code;
  end if;

  loop
    attempt := attempt + 1;
    code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    begin
      update public.profiles
        set friend_invite_code = code, updated_at = now()
      where id = uid and friend_invite_code is null;
      if found then
        return code;
      end if;
      select friend_invite_code into code from public.profiles where id = uid;
      if code is not null then
        return code;
      end if;
    exception when unique_violation then
      null;
    end;
    if attempt > 20 then
      raise exception 'invite_code_failed';
    end if;
  end loop;
end;
$$;

grant execute on function public.ensure_friend_invite_code() to authenticated;

-- Accept invite by code
create or replace function public.accept_friend_invite(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  other uuid;
  other_name text;
  a uuid;
  b uuid;
  existing public.friendships%rowtype;
begin
  if uid is null then
    raise exception 'not_authenticated';
  end if;
  if p_code is null or length(trim(p_code)) < 4 then
    raise exception 'invalid_code';
  end if;

  select id, display_name into other, other_name
  from public.profiles
  where friend_invite_code = upper(trim(p_code));

  if other is null then
    raise exception 'code_not_found';
  end if;
  if other = uid then
    raise exception 'cannot_friend_self';
  end if;

  a := least(uid, other);
  b := greatest(uid, other);

  select * into existing from public.friendships where user_a = a and user_b = b;
  if found then
    if existing.status = 'blocked' then
      raise exception 'friendship_blocked';
    end if;
    if existing.status = 'accepted' then
      return jsonb_build_object('ok', true, 'friend_id', other, 'display_name', other_name, 'already', true);
    end if;
    update public.friendships
      set status = 'accepted', updated_at = now()
    where id = existing.id;
  else
    insert into public.friendships (user_a, user_b, status, requested_by)
    values (a, b, 'accepted', uid);
  end if;

  return jsonb_build_object('ok', true, 'friend_id', other, 'display_name', other_name, 'already', false);
end;
$$;

grant execute on function public.accept_friend_invite(text) to authenticated;

-- List friends for current user
create or replace function public.list_friends()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  today date := public._budapest_today();
  result jsonb;
begin
  if uid is null then
    raise exception 'not_authenticated';
  end if;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.display_name), '[]'::jsonb)
  into result
  from (
    select
      case when f.user_a = uid then f.user_b else f.user_a end as friend_id,
      p.display_name,
      p.email,
      p.friendship_boost_points as their_boost,
      exists (
        select 1 from public.friend_pokes pk
        where pk.from_user = uid
          and pk.to_user = case when f.user_a = uid then f.user_b else f.user_a end
          and pk.date = today
      ) as poked_today
    from public.friendships f
    join public.profiles p
      on p.id = case when f.user_a = uid then f.user_b else f.user_a end
    where f.status = 'accepted'
      and (f.user_a = uid or f.user_b = uid)
  ) t;

  return result;
end;
$$;

grant execute on function public.list_friends() to authenticated;

-- Today's summary for a friend (respects their visibility)
create or replace function public.get_friend_today_summary(p_friend_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  today date := public._budapest_today();
  vis text;
  plan_id text;
  done_n int := 0;
  pending_n int := 0;
  total_n int := 0;
  goals_json jsonb := null;
begin
  if uid is null then
    raise exception 'not_authenticated';
  end if;
  if not public._are_friends(uid, p_friend_id) then
    raise exception 'not_friends';
  end if;

  select coalesce(s.friends_goal_visibility, 'count_only') into vis
  from public.user_settings s
  where s.user_id = p_friend_id;
  if vis is null then
    vis := 'count_only';
  end if;

  select dp.id into plan_id
  from public.day_plans dp
  where dp.user_id = p_friend_id and dp.date = today
  limit 1;

  if plan_id is null then
    return jsonb_build_object(
      'friend_id', p_friend_id,
      'date', today,
      'has_plan', false,
      'done', 0,
      'pending', 0,
      'total', 0,
      'visibility', vis,
      'goals', null
    );
  end if;

  select
    count(*) filter (where g.status = 'done'),
    count(*) filter (where g.status = 'pending'),
    count(*)
  into done_n, pending_n, total_n
  from public.goals g
  where g.day_plan_id = plan_id;

  if vis = 'full_text' then
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'position', g.position,
        'text', g.text,
        'status', g.status
      ) order by g.position
    ), '[]'::jsonb)
    into goals_json
    from public.goals g
    where g.day_plan_id = plan_id;
  end if;

  return jsonb_build_object(
    'friend_id', p_friend_id,
    'date', today,
    'has_plan', true,
    'done', done_n,
    'pending', pending_n,
    'total', total_n,
    'visibility', vis,
    'goals', goals_json
  );
end;
$$;

grant execute on function public.get_friend_today_summary(uuid) to authenticated;

-- Send poke (validates + inserts). Push is triggered by Edge Function using returned poke id.
create or replace function public.send_friend_poke(p_friend_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  today date := public._budapest_today();
  plan_id text;
  pending_n int;
  out_count int;
  poke_id uuid;
  token text;
  fname text;
begin
  if uid is null then
    raise exception 'not_authenticated';
  end if;
  if p_friend_id = uid then
    raise exception 'cannot_poke_self';
  end if;
  if not public._are_friends(uid, p_friend_id) then
    raise exception 'not_friends';
  end if;

  if exists (
    select 1 from public.friend_pokes
    where from_user = uid and to_user = p_friend_id and date = today
  ) then
    raise exception 'already_poked_today';
  end if;

  select count(*) into out_count
  from public.friend_pokes
  where from_user = uid and date = today;
  if out_count >= 5 then
    raise exception 'daily_poke_limit';
  end if;

  select dp.id into plan_id
  from public.day_plans dp
  where dp.user_id = p_friend_id and dp.date = today
  limit 1;

  if plan_id is null then
    raise exception 'friend_has_no_plan';
  end if;

  select count(*) into pending_n
  from public.goals g
  where g.day_plan_id = plan_id and g.status = 'pending';

  if pending_n < 1 then
    raise exception 'friend_no_pending';
  end if;

  insert into public.friend_pokes (from_user, to_user, date)
  values (uid, p_friend_id, today)
  returning id into poke_id;

  select expo_push_token, display_name into token, fname
  from public.profiles where id = p_friend_id;

  return jsonb_build_object(
    'ok', true,
    'poke_id', poke_id,
    'to_user', p_friend_id,
    'date', today,
    'expo_push_token', token,
    'friend_display_name', fname
  );
end;
$$;

grant execute on function public.send_friend_poke(uuid) to authenticated;

-- Award boost to poker(s) when pokee completes a goal
create or replace function public.try_award_friend_poke_boost(p_to_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  today date := public._budapest_today();
  r record;
  awarded int := 0;
  caller uuid := auth.uid();
begin
  -- Callers may only award for themselves (after completing a goal).
  -- Service role (auth.uid() null) may award for any user.
  if caller is not null and caller <> p_to_user then
    raise exception 'forbidden';
  end if;

  for r in
    select id, from_user
    from public.friend_pokes
    where to_user = p_to_user
      and date = today
      and boost_awarded_at is null
  loop
    update public.friend_pokes
      set boost_awarded_at = now()
    where id = r.id and boost_awarded_at is null;
    if found then
      update public.profiles
        set friendship_boost_points = friendship_boost_points + 1,
            updated_at = now()
      where id = r.from_user;
      awarded := awarded + 1;
    end if;
  end loop;

  return jsonb_build_object('awarded', awarded);
end;
$$;

-- Callable by authenticated user for self (after local done) or service role
grant execute on function public.try_award_friend_poke_boost(uuid) to authenticated;

create or replace function public.get_my_friend_profile()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  code text;
  pts int;
  vis text;
begin
  if uid is null then
    raise exception 'not_authenticated';
  end if;
  code := public.ensure_friend_invite_code();
  select friendship_boost_points into pts from public.profiles where id = uid;
  select coalesce(friends_goal_visibility, 'count_only') into vis
  from public.user_settings where user_id = uid;
  if vis is null then vis := 'count_only'; end if;
  return jsonb_build_object(
    'invite_code', code,
    'boost_points', coalesce(pts, 0),
    'friends_goal_visibility', vis
  );
end;
$$;

grant execute on function public.get_my_friend_profile() to authenticated;

-- Allow friends to read limited profile fields via list_friends only (already covered).
-- Own profile columns remain under existing RLS.
