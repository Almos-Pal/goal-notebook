-- Seed a fake "test-bot" friend account for manual Friends UI testing.
-- Idempotent: re-running updates the same email user.

do $$
declare
  bot_id uuid;
  bot_email text := 'test-bot@goalnotebook.test';
  invite text := 'TESTBOT1';
  today_bp date := (timezone('Europe/Budapest', now()))::date;
  plan_id text;
  now_iso timestamptz := now();
begin
  select id into bot_id from auth.users where lower(email) = lower(bot_email) limit 1;

  if bot_id is null then
    bot_id := gen_random_uuid();

    insert into auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      confirmation_token,
      recovery_token,
      email_change_token_new,
      email_change
    ) values (
      '00000000-0000-0000-0000-000000000000',
      bot_id,
      'authenticated',
      'authenticated',
      bot_email,
      crypt('testbot-local-only', gen_salt('bf')),
      now_iso,
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"test-bot","name":"test-bot"}'::jsonb,
      now_iso,
      now_iso,
      '',
      '',
      '',
      ''
    );

    insert into auth.identities (
      id,
      user_id,
      identity_data,
      provider,
      provider_id,
      last_sign_in_at,
      created_at,
      updated_at
    ) values (
      gen_random_uuid(),
      bot_id,
      jsonb_build_object(
        'sub', bot_id::text,
        'email', bot_email,
        'email_verified', true,
        'phone_verified', false
      ),
      'email',
      bot_email,
      now_iso,
      now_iso,
      now_iso
    );
  else
    update auth.users
      set raw_user_meta_data =
            coalesce(raw_user_meta_data, '{}'::jsonb)
            || '{"full_name":"test-bot","name":"test-bot"}'::jsonb,
          updated_at = now_iso
    where id = bot_id;
  end if;

  insert into public.profiles (id, email, display_name, friendship_boost_points, friend_invite_code, created_at, updated_at)
  values (bot_id, bot_email, 'test-bot', 3, invite, now_iso, now_iso)
  on conflict (id) do update set
    email = excluded.email,
    display_name = 'test-bot',
    friendship_boost_points = greatest(public.profiles.friendship_boost_points, 3),
    friend_invite_code = invite,
    updated_at = now_iso;

  insert into public.user_settings (
    user_id, money_mode, kill_switch, stake_huf, persely_label,
    enable_debug_checks, evening_reminders, vision_provider,
    friends_goal_visibility, updated_at
  ) values (
    bot_id, 'dry_run', true, 2500, 'OTP Persely',
    false, true, 'gemini',
    'full_text', now_iso
  )
  on conflict (user_id) do update set
    friends_goal_visibility = 'full_text',
    updated_at = now_iso;

  plan_id := 'plan_testbot_' || to_char(today_bp, 'YYYYMMDD');

  delete from public.goals where user_id = bot_id and day_plan_id = plan_id;
  delete from public.day_plans where id = plan_id;

  insert into public.day_plans (id, user_id, date, plan_capture_id, proof_capture_id, enforced_at, created_at, updated_at)
  values (plan_id, bot_id, today_bp, null, null, null, now_iso, now_iso);

  insert into public.goals (id, user_id, day_plan_id, position, text, status, completed_at, completed_via) values
    ('goal_testbot_1_' || to_char(today_bp, 'YYYYMMDD'), bot_id, plan_id, 1, 'Ship Friends UI', 'done', now_iso - interval '2 hours', 'debug'),
    ('goal_testbot_2_' || to_char(today_bp, 'YYYYMMDD'), bot_id, plan_id, 2, 'Poke testing', 'pending', null, null),
    ('goal_testbot_3_' || to_char(today_bp, 'YYYYMMDD'), bot_id, plan_id, 3, 'Widget sync', 'pending', null, null),
    ('goal_testbot_4_' || to_char(today_bp, 'YYYYMMDD'), bot_id, plan_id, 4, 'Walk 20 min', 'pending', null, null),
    ('goal_testbot_5_' || to_char(today_bp, 'YYYYMMDD'), bot_id, plan_id, 5, 'Read 15 pages', 'done', now_iso - interval '1 hour', 'debug'),
    ('goal_testbot_6_' || to_char(today_bp, 'YYYYMMDD'), bot_id, plan_id, 6, 'Inbox zero', 'pending', null, null);

  raise notice 'test-bot ready id=% invite=% date=%', bot_id, invite, today_bp;
end $$;

select
  p.display_name,
  p.email,
  p.friend_invite_code,
  p.friendship_boost_points,
  s.friends_goal_visibility,
  dp.date as today_plan,
  (select count(*) from public.goals g where g.day_plan_id = dp.id and g.status = 'pending') as pending_goals
from public.profiles p
left join public.user_settings s on s.user_id = p.id
left join public.day_plans dp
  on dp.user_id = p.id
 and dp.date = (timezone('Europe/Budapest', now()))::date
where p.email = 'test-bot@goalnotebook.test';
