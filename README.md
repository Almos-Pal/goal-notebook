# Goal Notebook

Expo app for personal accountability: write **6 goals** in a notebook, digitize them, prove the day with a checked-notebook photo, and dry-run **2 500 Ft** stakes toward an **OTP Persely** for anything still open at Europe/Budapest midnight.

## Run (dev)

Requires **Expo Go** or a native build. Project is on **Expo SDK 54**.

```bash
npm install
cp .env.example .env   # fill Supabase keys — see docs/SETUP-AUTH.md
npm start
```

```bash
npm test
npm run typecheck
```

## Android APK (friends / sideload)

```bash
npx expo prebuild --platform android
cd android && ./gradlew assembleRelease
# → android/app/build/outputs/apk/release/app-release.apk
```

Shareable copy path used locally: `dist/GoalNotebook-1.0.0.apk`.

Friends install with **Install unknown apps** allowed for the file source (Files / Chrome / Drive).

Do **not** commit `.env`. Each tester needs Supabase keys / their own sign-in against your project.

## How to use

1. **Settings** — Google account (optional), vision API key (on-device), stake, reminders.
2. **Plan** — Yesterday / Today / Tomorrow → photo or type 6 goals → confirm.
3. **Today** — day’s list. Debug tools under Settings → Debug.
4. **Proof** — checked notebook photo → confirm.
5. After midnight (local reminder + open app) — pending → missed + Persely amounts in **History**.

**Phase 4 (live auto Persely / bank money) is paused.**

## Docs

- Auth setup: [`docs/SETUP-AUTH.md`](docs/SETUP-AUTH.md)
- Spec: [`docs/SPECIFICATION.md`](docs/SPECIFICATION.md)
