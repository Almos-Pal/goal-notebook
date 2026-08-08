# Setup: Google login + Supabase database

The app already has **Sign in with Google** and cloud sync in Settings → Account.  
Nothing works until you create a Supabase project, enable Google OAuth, and add keys to `.env`.

## Checklist

1. Create Supabase project  
2. Run SQL schema  
3. Create Google Cloud OAuth clients  
4. Connect Google in Supabase Auth  
5. Add redirect URLs  
6. Fill `.env` and restart the app  
7. Sign in from Settings  

---

## 1. Supabase project

1. Go to [https://supabase.com](https://supabase.com) → **New project**.  
2. Note the region (EU is fine for Hungary).  
3. Open **Project Settings → API**:
   - **Project URL** → `EXPO_PUBLIC_SUPABASE_URL`
   - **anon public** key → `EXPO_PUBLIC_SUPABASE_ANON_KEY`  
4. Never put the **service_role** key in the app.

## 2. Database schema

1. Supabase → **SQL Editor** → New query.  
2. Paste and run the full file: [`supabase/schema.sql`](../supabase/schema.sql).  
3. Confirm tables exist: `profiles`, `user_settings`, `day_plans`, `goals`, `captures`, `transfers`.

RLS is enabled so each user only sees their own rows.

## 3. Google Cloud OAuth

1. [Google Cloud Console](https://console.cloud.google.com/) → create/select a project.  
2. **APIs & Services → OAuth consent screen** → External (or Internal if Workspace) → fill app name `Goal Notebook` → save.  
3. **Credentials → Create credentials → OAuth client ID**:
   - **Web application** (required for Supabase):
     - Name: `Goal Notebook Web`
     - Authorized redirect URIs → add:
       - `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`
     - Copy **Client ID** and **Client secret**.
   - Optional later: **iOS** client with bundle ID `app.goalnotebook.personal` (native Google SDK; not required for the browser OAuth flow we ship).

## 4. Enable Google in Supabase

1. Supabase → **Authentication → Providers → Google** → Enable.  
2. Paste **Client ID** and **Client Secret** from the Web OAuth client.  
3. Save.

## 5. Redirect URLs

Deployed auth helper: **`https://goal-notebook-auth.vercel.app/auth/callback`**  
(source: [`auth-web/`](../auth-web/))

1. Supabase → **Authentication → URL Configuration**
2. **Site URL:** `https://goal-notebook-auth.vercel.app` (Expo Go) **or** `goalnotebook://auth/callback` (native-only is fine too)
3. **Redirect URLs** (add all you use):
   - `https://goal-notebook-auth.vercel.app/auth/callback` — Expo Go
   - `goalnotebook://auth/callback` — **required for native iOS and Android** (Android intent-filter: scheme `goalnotebook`, host `auth`)
4. App `.env` (Expo Go only — native ignores this and uses the custom scheme):
   ```
   EXPO_PUBLIC_AUTH_REDIRECT_URL=https://goal-notebook-auth.vercel.app/auth/callback
   ```
5. Restart Expo / reload the native app after changing env

**Native sign-in:** the app redirects to `goalnotebook://auth/callback`. If Google finishes but you see “did not return to the app”, the custom scheme URL is missing from Supabase Redirect URLs.

**Do not** set Site URL to `https://….supabase.co` (causes `requested path is invalid`).

**Google Cloud** Web client redirect stays:
`https://iroyzvtgrbyhvwvsuajh.supabase.co/auth/v1/callback`

## 6. App `.env`

```bash
cp .env.example .env
```

Edit `.env`:

```
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJ...your_anon_key
```

Restart Metro (`npx expo start -c`) so env vars reload. Rebuild the native app if you changed the scheme (`npx expo prebuild` / `npx expo run:ios`).

## 7. Sign in

1. Open the app → **Settings → Account**.  
2. Tap **Sign in with Google** (browser sheet).  
3. After success you should see your email.  
4. Tap **Sync now** to push/pull plans and history.

Vision API keys stay **on-device only** and are never uploaded.

## What syncs

| Data | Cloud |
| --- | --- |
| Settings (stake, reminders, vision provider) | Yes |
| Day plans + goals | Yes (merged across devices) |
| Transfers / stake log | Yes |
| Capture metadata + OCR JSON | Yes |
| Plan / proof photos | Yes → Storage bucket `captures` |
| Expo push token | Yes → `profiles.expo_push_token` |
| Vision API key | No |

## Cloud midnight push

1. Run migration: [`supabase/migrations/20260808_push_storage.sql`](../supabase/migrations/20260808_push_storage.sql)  
2. Deploy + schedule: see [`supabase/functions/midnight-enforce/README.md`](../supabase/functions/midnight-enforce/README.md)  
3. Sign in → allow notifications → Settings → **Register push token**

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Account says “Add Supabase keys…” | `.env` missing or still has `YOUR_PROJECT` placeholders; restart Expo |
| `redirect_uri_mismatch` | Web client redirect must include `https://…supabase.co/auth/v1/callback` |
| Browser closes with no session | Add your exact `goalnotebook://…` / `exp://…` URL under Supabase Redirect URLs |
| Sync RLS error | Re-run `supabase/schema.sql`; confirm you are signed in |
| Photo missing on other device | Run push_storage migration; re-sync after capturing |
| Works only in simulator | Same `.env`; device must reach Supabase (internet) |

## Later

- Live Persely bank transfers (Phase 4 — paused)  
- Sign in with Apple (needed before App Store if Google is offered)

## Official docs

- [Supabase Google (React Native)](https://supabase.com/docs/guides/auth/social-login/auth-google?platform=react-native)  
- [Supabase + Expo](https://supabase.com/docs/guides/getting-started/tutorials/with-expo-react-native)
