// Deploy: supabase functions deploy friend-poke --no-verify-jwt
// Client calls after send_friend_poke RPC with Authorization: user JWT
// Body: { poke_id, expo_push_token?, to_user }

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return json({ error: 'method_not_allowed' }, 405);
    }

    const authHeader = req.headers.get('Authorization') ?? '';
    if (!authHeader.startsWith('Bearer ')) {
      return json({ error: 'unauthorized' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return json({ error: 'unauthorized' }, 401);
    }

    const body = await req.json().catch(() => ({}));
    const pokeId = body.poke_id as string | undefined;
    let token = body.expo_push_token as string | null | undefined;
    const toUser = body.to_user as string | undefined;

    const admin = createClient(supabaseUrl, serviceKey);

    if (pokeId) {
      const { data: poke } = await admin
        .from('friend_pokes')
        .select('id, from_user, to_user')
        .eq('id', pokeId)
        .maybeSingle();
      if (!poke || poke.from_user !== userData.user.id) {
        return json({ error: 'poke_not_found' }, 404);
      }
      if (!token) {
        const { data: profile } = await admin
          .from('profiles')
          .select('expo_push_token')
          .eq('id', poke.to_user)
          .maybeSingle();
        token = profile?.expo_push_token ?? null;
      }
    } else if (toUser) {
      const { data: profile } = await admin
        .from('profiles')
        .select('expo_push_token')
        .eq('id', toUser)
        .maybeSingle();
      token = profile?.expo_push_token ?? null;
    }

    if (!token) {
      return json({ ok: true, pushed: false, reason: 'no_token' });
    }

    const { data: fromProfile } = await admin
      .from('profiles')
      .select('display_name, avatar_path')
      .eq('id', userData.user.id)
      .maybeSingle();
    const fromName = (fromProfile?.display_name || 'A friend').trim() || 'A friend';
    const avatarPath = fromProfile?.avatar_path as string | null | undefined;
    const avatarUrl = avatarPath
      ? `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/public/avatars/${avatarPath}`
      : null;

    const pushPayload: Record<string, unknown> = {
      to: token,
      title: fromName,
      body: 'Keep going — finish today’s six. You’ve got this.',
      data: {
        kind: 'friend_poke',
        from_name: fromName,
        ...(avatarUrl
          ? {
              avatar_url: avatarUrl,
              image_url: avatarUrl,
            }
          : {}),
      },
      sound: 'default',
      mutableContent: true,
    };
    if (avatarUrl) {
      pushPayload.richContent = { image: avatarUrl };
    }

    const pushRes = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(pushPayload),
    });

    const pushJson = await pushRes.json().catch(() => null);
    return json({ ok: true, pushed: pushRes.ok, push: pushJson });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
