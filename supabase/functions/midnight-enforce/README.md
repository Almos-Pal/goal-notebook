# Midnight cloud enforcement

## What it does

Every hour the Edge Function runs. If local time in `Europe/Budapest` is **00:00–00:45**, it:

1. Finds `day_plans` for **yesterday** with `enforced_at` null  
2. Marks remaining `pending` goals `missed`  
3. Inserts dry-run `transfers` (idempotent)  
4. Sends Expo push with emoji copy (amount or hurray)

## One-time setup

### 1. SQL

Run in SQL Editor:

1. [`../schema.sql`](../schema.sql) (if not already)  
2. [`../migrations/20260808_push_storage.sql`](../migrations/20260808_push_storage.sql)

### 2. Deploy function

```bash
# from repo root — install CLI once: npm i -g supabase
supabase login
supabase link --project-ref iroyzvtgrbyhvwvsuajh
supabase functions deploy midnight-enforce --no-verify-jwt
```

Optional secret so only your cron can call it:

```bash
supabase secrets set CRON_SECRET=long-random-string
```

### 3. Schedule

Supabase Dashboard → **Edge Functions** → `midnight-enforce` → **Schedules**

- Cron: `0 * * * *` (every hour)  
- Or: `5 22,23 * * *` (UTC near Budapest midnight)

Manual test:

```bash
curl -X POST "https://iroyzvtgrbyhvwvsuajh.supabase.co/functions/v1/midnight-enforce?force=1" \
  -H "Authorization: Bearer $CRON_SECRET"
```

(`force=1` skips the midnight window check.)

### 4. App

Sign in → allow notifications → Expo push token is written to `profiles.expo_push_token`.

## Note

Live Persely bank money stays paused; cloud job uses the same dry-run transfer rows as the phone.
