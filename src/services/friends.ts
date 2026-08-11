import { supabase } from './supabase';

export type FriendsGoalVisibility = 'count_only' | 'full_text';

export type FriendListItem = {
  friend_id: string;
  display_name: string | null;
  email: string | null;
  their_boost: number;
  poked_today: boolean;
  avatar_path?: string | null;
};

export type FriendTodaySummary = {
  friend_id: string;
  date: string;
  has_plan: boolean;
  done: number;
  pending: number;
  total: number;
  visibility: FriendsGoalVisibility;
  goals: { position: number; text: string; status: string }[] | null;
};

export type MyFriendProfile = {
  invite_code: string;
  boost_points: number;
  friends_goal_visibility: FriendsGoalVisibility;
  avatar_path?: string | null;
};

function assertSupabase() {
  if (!supabase) throw new Error('Supabase is not configured. Sign in first.');
  return supabase;
}

function normalizeFriendProfile(data: unknown): MyFriendProfile | null {
  const raw = typeof data === 'string' ? (JSON.parse(data) as unknown) : data;
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const invite =
    typeof row.invite_code === 'string'
      ? row.invite_code.trim()
      : typeof row.friend_invite_code === 'string'
        ? row.friend_invite_code.trim()
        : '';
  if (!invite) return null;
  const vis = row.friends_goal_visibility;
  return {
    invite_code: invite.toUpperCase(),
    boost_points: typeof row.boost_points === 'number' ? row.boost_points : 0,
    friends_goal_visibility:
      vis === 'full_text' || vis === 'count_only' ? vis : 'count_only',
    avatar_path: typeof row.avatar_path === 'string' ? row.avatar_path : null,
  };
}

export async function fetchMyFriendProfile(): Promise<MyFriendProfile> {
  const client = assertSupabase();
  const { data, error } = await client.rpc('get_my_friend_profile');
  if (error) throw error;
  try {
    const parsed = normalizeFriendProfile(data);
    if (parsed) return parsed;
  } catch {
    /* fall through */
  }
  throw new Error('Could not load invite code. Run the Friends SQL migration in Supabase.');
}

export async function acceptFriendInvite(code: string): Promise<{
  ok: boolean;
  friend_id: string;
  display_name: string | null;
  already: boolean;
}> {
  const client = assertSupabase();
  const { data, error } = await client.rpc('accept_friend_invite', {
    p_code: code.trim().toUpperCase(),
  });
  if (error) throw error;
  return data as {
    ok: boolean;
    friend_id: string;
    display_name: string | null;
    already: boolean;
  };
}

export async function listFriends(): Promise<FriendListItem[]> {
  const client = assertSupabase();
  const { data, error } = await client.rpc('list_friends');
  if (error) throw error;
  return (data as FriendListItem[]) ?? [];
}

export async function getFriendTodaySummary(
  friendId: string,
): Promise<FriendTodaySummary> {
  const client = assertSupabase();
  const { data, error } = await client.rpc('get_friend_today_summary', {
    p_friend_id: friendId,
  });
  if (error) throw error;
  return data as FriendTodaySummary;
}

export async function sendFriendPoke(friendId: string): Promise<{
  ok: boolean;
  poke_id: string;
  to_user: string;
  expo_push_token: string | null;
}> {
  const client = assertSupabase();
  const { data, error } = await client.rpc('send_friend_poke', {
    p_friend_id: friendId,
  });
  if (error) throw error;
  const result = data as {
    ok: boolean;
    poke_id: string;
    to_user: string;
    expo_push_token: string | null;
  };

  // Best-effort remote push
  try {
    const session = (await client.auth.getSession()).data.session;
    const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.replace(/\/$/, '');
    if (session?.access_token && url) {
      await fetch(`${url}/functions/v1/friend-poke`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          poke_id: result.poke_id,
          to_user: result.to_user,
          expo_push_token: result.expo_push_token,
        }),
      });
    }
  } catch {
    /* poke persisted even if push fails */
  }

  return result;
}

export async function tryAwardFriendPokeBoost(toUserId: string): Promise<number> {
  const client = assertSupabase();
  const { data, error } = await client.rpc('try_award_friend_poke_boost', {
    p_to_user: toUserId,
  });
  if (error) throw error;
  return (data as { awarded?: number })?.awarded ?? 0;
}

export async function setFriendsGoalVisibility(
  visibility: FriendsGoalVisibility,
): Promise<void> {
  const client = assertSupabase();
  const uid = (await client.auth.getUser()).data.user?.id;
  if (!uid) throw new Error('Not signed in');
  const { error } = await client.from('user_settings').upsert(
    {
      user_id: uid,
      friends_goal_visibility: visibility,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );
  if (error) throw error;
}

export function inviteDeepLink(code: string): string {
  return `goalnotebook://friend-invite?code=${encodeURIComponent(code)}`;
}

export function friendlyRpcError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/code_not_found/i.test(raw)) return 'That invite code was not found.';
  if (/cannot_friend_self/i.test(raw)) return 'You cannot add yourself.';
  if (/already_poked_today/i.test(raw)) return 'Already poked this friend today.';
  if (/daily_poke_limit/i.test(raw)) return 'Daily poke limit reached (5).';
  if (/friend_has_no_plan/i.test(raw)) return 'Friend has no plan for today.';
  if (/friend_no_pending/i.test(raw)) return 'Friend already finished today’s goals.';
  if (/not_friends/i.test(raw)) return 'You are not friends with this user.';
  if (/not_authenticated/i.test(raw)) return 'Sign in to use Friends.';
  return raw || 'Something went wrong.';
}
