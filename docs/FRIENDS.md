# Friends — feature specification

Version: 1.0  
Last updated: 2026-08-11  
Product rules locked in the Friends implementation plan.

Companion to [`SPECIFICATION.md`](SPECIFICATION.md). Notebook proof remains authoritative; Friends is social accountability only.

## 1. Concepts

| Term | Meaning |
|------|---------|
| Friendship | Accepted pair of signed-in users (`friendships.status = accepted`) |
| Invite code | Short unique code on `profiles.friend_invite_code` + deep link |
| Poke | One motivational nudge per friend pair per Budapest calendar day |
| Friendship boost | Social points (+1 when a pokee completes ≥1 goal after a poke that day). **Does not** affect Persely stakes |
| Visibility | Owner setting: `count_only` (default) or `full_text` for what friends see about today |

## 2. User flows

### Invite → accept

1. User opens **Friends** → sees invite code + Share link (`goalnotebook://friend-invite?code=…`).
2. Friend signs in (Google), pastes code or opens deep link → `accept_friend_invite`.
3. Both appear on each other’s Friends list.

### Poke → boost

1. Poker taps **Poke** on a friend who has today’s plan with ≥1 `pending` goal.
2. Server inserts `friend_pokes` (unique per pair/day), sends Expo push.
3. If pokee later that day marks ≥1 goal `pending` → `done`, poker gets +1 boost (once per poke row).

### Privacy

- Settings → “Friends can see today’s task text”.
- Off (`count_only`): friends see `done/total` only.
- On (`full_text`): friends also see goal texts + status.

## 3. Rules & edge cases

- No accepted friendship → no poke / no summary.
- No day plan today, or all goals done/missed with none pending → poke disabled.
- Max **1 poke / pair / Budapest day**; max **5 outgoing pokes / user / day**.
- Self-invite rejected; blocked friendships ignored.
- Unfriend / block: set `status = blocked` (or delete); no further poke.
- Push may fail (Personal Team iOS); poke row still recorded; UI shows soft warning.
- Boost never moves money or changes stake rules.
- Friends UI must not present digital check-off as the primary habit.

## 4. Data model

See `supabase/migrations/20260811_friends.sql`.

- `profiles.friend_invite_code`, `friendship_boost_points`
- `user_settings.friends_goal_visibility`
- `friendships`, `friend_pokes`
- RPCs: `ensure_friend_invite_code`, `accept_friend_invite`, `list_friends`, `get_friend_today_summary`, `send_friend_poke`, `try_award_friend_poke_boost`

## 5. Push

- `send_friend_poke` (security definer) validates + inserts poke, then Edge Function or direct Expo HTTP from RPC helper path.
- Preferred: client calls RPC; RPC returns poke id; Edge `friend-poke` sends push with service role (same pattern as midnight-enforce).
- Message: title = friend’s display name; body motivational (no “poke” wording); avatar via local attachment (debug) / Expo `richContent.image` + Notification Service Extension (`targets/notification-service`) for remote iOS.

## 6. UI / UX

Brand: ink / paper / accent `#2F6F5E`, Fraunces + Source Sans.

App shell tabs: **Today · Capture · Friends · More** (History + Settings live under More).

- **FriendsScreen** hero: title + boost score (not a dashboard of cards).
- Invite strip: monospace code, Copy / Share; accept field below.
- Friend rows: avatar (or monogram), progress ring, Poke CTA; tap row → **FriendProfile**.
- **FriendProfile**: today summary only (done/total, optional goal text if `full_text`, boost, poke, avatar). **Shared streaks are not available yet** — local streak stays on History.
- **Avatar**: Settings → Account photo upload to public Supabase Storage bucket `avatars` (`profiles.avatar_path`).
- Empty state: `friends-empty.svg`.
- Motion: poke scale, boost pop, empty→list fade.
- SVGs under `assets/friends/` via `react-native-svg`.

| Asset | Role |
|-------|------|
| `poke.svg` | Poke CTA |
| `boost.svg` | Boost score |
| `invite.svg` | Invite / share |
| `friends-empty.svg` | Empty list |
| `privacy-lock.svg` / `privacy-open.svg` | Visibility |
| Progress ring component | 0–6 done |

## 7. Non-goals

- Money / stake sharing, chat, public leaderboards, story feed
- Replacing midnight enforcement with pokes
- Public email directory search
