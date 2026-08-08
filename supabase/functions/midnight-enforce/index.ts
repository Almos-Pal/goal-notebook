// Supabase Edge Function: midnight enforcement + Expo push
// Deploy: supabase functions deploy midnight-enforce --no-verify-jwt
// Secret: CRON_SECRET (optional Authorization: Bearer …)
// Schedule (Dashboard → Edge Functions → Schedules): every hour; function no-ops unless Budapest hour is 0.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { DateTime } from 'https://esm.sh/luxon@3.5.0';

const TIMEZONE = 'Europe/Budapest';

type GoalRow = {
  id: string;
  day_plan_id: string;
  position: number;
  text: string;
  status: string;
};

Deno.serve(async (req) => {
  try {
    const cronSecret = Deno.env.get('CRON_SECRET');
    if (cronSecret) {
      const auth = req.headers.get('Authorization') ?? '';
      if (auth !== `Bearer ${cronSecret}`) {
        return json({ error: 'unauthorized' }, 401);
      }
    }

    const force = new URL(req.url).searchParams.get('force') === '1';
    const nowBp = DateTime.now().setZone(TIMEZONE);
    if (!force && (nowBp.hour !== 0 || nowBp.minute > 45)) {
      return json({ skipped: true, reason: 'not_budapest_midnight_window', now: nowBp.toISO() });
    }

    const targetDate = nowBp.minus({ days: 1 }).toISODate();
    if (!targetDate) return json({ error: 'bad_date' }, 500);

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const admin = createClient(supabaseUrl, serviceKey);

    const { data: plans, error: plansError } = await admin
      .from('day_plans')
      .select('id, user_id, date, enforced_at')
      .eq('date', targetDate)
      .is('enforced_at', null);

    if (plansError) throw plansError;
    if (!plans?.length) {
      return json({ ok: true, targetDate, enforced: 0 });
    }

    const results: unknown[] = [];

    for (const plan of plans) {
      const { data: settings } = await admin
        .from('user_settings')
        .select('stake_huf, persely_label')
        .eq('user_id', plan.user_id)
        .maybeSingle();

      const stake = settings?.stake_huf ?? 2500;
      const sink = settings?.persely_label ?? 'OTP Persely';

      const { data: goals, error: goalsError } = await admin
        .from('goals')
        .select('id, day_plan_id, position, text, status')
        .eq('day_plan_id', plan.id);

      if (goalsError) throw goalsError;

      const nowIso = new Date().toISOString();
      let missed = 0;
      let totalHuf = 0;

      for (const goal of (goals ?? []) as GoalRow[]) {
        if (goal.status !== 'pending') continue;

        const idempotencyKey = `${plan.date}:${goal.id}`;
        const { data: existing } = await admin
          .from('transfers')
          .select('id')
          .eq('user_id', plan.user_id)
          .eq('idempotency_key', idempotencyKey)
          .maybeSingle();

        await admin
          .from('goals')
          .update({ status: 'missed', completed_at: null, completed_via: null })
          .eq('id', goal.id);

        if (!existing) {
          const transferId = `xfer_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
          await admin.from('transfers').insert({
            id: transferId,
            user_id: plan.user_id,
            goal_id: goal.id,
            day_plan_id: plan.id,
            date: plan.date,
            amount: stake,
            currency: 'HUF',
            provider: 'dry_run',
            provider_ref: `dry_${idempotencyKey}`,
            status: 'succeeded',
            idempotency_key: idempotencyKey,
            created_at: nowIso,
          });
          missed += 1;
          totalHuf += stake;
        } else {
          missed += 1;
          totalHuf += stake;
        }
      }

      await admin
        .from('day_plans')
        .update({ enforced_at: nowIso, updated_at: nowIso })
        .eq('id', plan.id);

      const { data: profile } = await admin
        .from('profiles')
        .select('expo_push_token')
        .eq('id', plan.user_id)
        .maybeSingle();

      const token = profile?.expo_push_token as string | null;
      if (token) {
        const title =
          missed === 0
            ? '🎉 Goal Notebook · perfect day'
            : '📒 Goal Notebook · day closed';
        const body =
          missed === 0
            ? `Hurray! All 6 done — 0 Ft to ${sink} today 🙌`
            : `💸 ${missed} goal${missed === 1 ? '' : 's'} · send ${totalHuf} Ft to ${sink}`;

        await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Accept-Encoding': 'gzip, deflate',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            to: token,
            sound: 'default',
            title,
            body,
          }),
        });
      }

      results.push({
        userId: plan.user_id,
        planId: plan.id,
        date: plan.date,
        missed,
        totalHuf,
        pushed: Boolean(token),
      });
    }

    return json({ ok: true, targetDate, enforced: results.length, results });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return json({ error: message }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
