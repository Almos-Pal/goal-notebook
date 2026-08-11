# Friend poke push

Deploy:

```bash
supabase functions deploy friend-poke --no-verify-jwt
```

Flow:

1. App (signed-in) calls RPC `send_friend_poke(friend_id)`.
2. App POSTs to this function with user JWT and `{ poke_id, expo_push_token?, to_user }`.
3. Function verifies the poke belongs to the caller, loads pokee token if needed, sends Expo push.

Local reminders still work without remote Push; iOS Personal Team may not receive remote pokes.
