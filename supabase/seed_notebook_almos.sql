-- Correct Aug 8 order/texts for pal.almos04@gmail.com (notebook catch-up).
-- Order: Biblia, nagy gyüli, 10k lépés, ebéd ötlet, side project, munka
-- Missed: nagy gyüli + 10k lépés → 5000 Ft dry-run

do $$
declare
  uid uuid;
  plan8 text := 'plan_2026-08-08_seed';
  plan9 text := 'plan_2026-08-09_seed';
  now_iso timestamptz := now();
  close8 timestamptz := timestamptz '2026-08-08 22:00:00+00';
begin
  select id into uid
  from auth.users
  where lower(email) = lower('pal.almos04@gmail.com')
  limit 1;

  if uid is null then
    raise exception 'User pal.almos04@gmail.com not found';
  end if;

  delete from public.transfers where user_id = uid;
  delete from public.goals where user_id = uid;
  delete from public.day_plans where user_id = uid;
  delete from public.captures where user_id = uid;

  insert into public.user_settings (user_id, money_mode, kill_switch, stake_huf, persely_label, enable_debug_checks, evening_reminders, vision_provider, updated_at)
  values (uid, 'dry_run', true, 2500, 'OTP Persely', false, true, 'gemini', now_iso)
  on conflict (user_id) do update set updated_at = now_iso;

  insert into public.day_plans (id, user_id, date, plan_capture_id, proof_capture_id, enforced_at, created_at, updated_at)
  values (plan8, uid, '2026-08-08', null, null, close8, close8, close8);

  insert into public.goals (id, user_id, day_plan_id, position, text, status, completed_at, completed_via) values
    ('goal_20260808_1', uid, plan8, 1, 'Biblia', 'done', close8 - interval '6 hours', 'proof'),
    ('goal_20260808_2', uid, plan8, 2, 'nagy gyüli', 'missed', null, null),
    ('goal_20260808_3', uid, plan8, 3, '10k lépés', 'missed', null, null),
    ('goal_20260808_4', uid, plan8, 4, 'ebéd ötlet', 'done', close8 - interval '4 hours', 'proof'),
    ('goal_20260808_5', uid, plan8, 5, 'side project', 'done', close8 - interval '3 hours', 'proof'),
    ('goal_20260808_6', uid, plan8, 6, 'munka', 'done', close8 - interval '2 hours', 'proof');

  insert into public.transfers (
    id, user_id, goal_id, day_plan_id, date, amount, currency, provider, provider_ref, status, idempotency_key, created_at
  ) values
    ('xfer_20260808_2', uid, 'goal_20260808_2', plan8, '2026-08-08', 2500, 'HUF', 'dry_run', 'dry_2026-08-08:goal_20260808_2', 'succeeded', '2026-08-08:goal_20260808_2', close8),
    ('xfer_20260808_3', uid, 'goal_20260808_3', plan8, '2026-08-08', 2500, 'HUF', 'dry_run', 'dry_2026-08-08:goal_20260808_3', 'succeeded', '2026-08-08:goal_20260808_3', close8);

  insert into public.day_plans (id, user_id, date, plan_capture_id, proof_capture_id, enforced_at, created_at, updated_at)
  values (plan9, uid, '2026-08-09', null, null, null, now_iso, now_iso);

  insert into public.goals (id, user_id, day_plan_id, position, text, status, completed_at, completed_via) values
    ('goal_20260809_1', uid, plan9, 1, '10k', 'pending', null, null),
    ('goal_20260809_2', uid, plan9, 2, 'push', 'pending', null, null),
    ('goal_20260809_3', uid, plan9, 3, 'ebéd', 'pending', null, null),
    ('goal_20260809_4', uid, plan9, 4, 'biblia', 'pending', null, null),
    ('goal_20260809_5', uid, plan9, 5, 'munka', 'pending', null, null),
    ('goal_20260809_6', uid, plan9, 6, 'szoba', 'pending', null, null);

  raise notice 'Updated Aug 8 order; 2 missed → 5000 Ft';
end $$;
