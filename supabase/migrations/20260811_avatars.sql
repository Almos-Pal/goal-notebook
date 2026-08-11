-- Avatar upload for signed-in profiles (public read, own write)

alter table public.profiles
  add column if not exists avatar_path text;

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

drop policy if exists "avatars_storage_select_public" on storage.objects;
drop policy if exists "avatars_storage_insert_own" on storage.objects;
drop policy if exists "avatars_storage_update_own" on storage.objects;
drop policy if exists "avatars_storage_delete_own" on storage.objects;

-- Public bucket: anyone can read objects (needed for friends list / profile)
create policy "avatars_storage_select_public" on storage.objects
  for select using (bucket_id = 'avatars');

create policy "avatars_storage_insert_own" on storage.objects
  for insert with check (
    bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "avatars_storage_update_own" on storage.objects
  for update using (
    bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "avatars_storage_delete_own" on storage.objects
  for delete using (
    bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1]
  );

-- Include avatar_path in friend list (preserve original poke/date logic)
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
      p.avatar_path,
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
  av text;
begin
  if uid is null then
    raise exception 'not_authenticated';
  end if;
  code := public.ensure_friend_invite_code();
  select friendship_boost_points, avatar_path into pts, av
  from public.profiles where id = uid;
  select coalesce(friends_goal_visibility, 'count_only') into vis
  from public.user_settings where user_id = uid;
  if vis is null then vis := 'count_only'; end if;
  return jsonb_build_object(
    'invite_code', code,
    'boost_points', coalesce(pts, 0),
    'friends_goal_visibility', vis,
    'avatar_path', av
  );
end;
$$;
