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

Shareable copy path used locally: `dist/GoalNotebook-1.0.2.apk`.

Friends install with **Install unknown apps** allowed for the file source (Files / Chrome / Drive).

Do **not** commit `.env`. Each tester needs Supabase keys / their own sign-in against your project.

## iOS widgets (home + Lock Screen)

Native WidgetKit target in [`targets/widget`](targets/widget) (via `@bacons/apple-targets`). Shows today’s six goals; home-screen rows are tappable (**intent** check-offs — notebook proof remains authoritative).

```bash
npx expo prebuild --platform ios --clean
npx expo run:ios --device
```

For use **away from your Mac** (no Metro), install a **Release** build so the JS bundle is embedded:

```bash
# after ios/ exists
xcodebuild -workspace ios/GoalNotebook.xcworkspace -scheme GoalNotebook \
  -configuration Release -destination 'id=<YOUR_IPHONE_UDID>' \
  -allowProvisioningUpdates -derivedDataPath /tmp/gn-ios-release \
  DEVELOPMENT_TEAM=6BXG4NPGKC build
xcrun devicectl device install app --device <YOUR_IPHONE_UDID> \
  /tmp/gn-ios-release/Build/Products/Release-iphoneos/GoalNotebook.app
```

Debug builds show “No script URL provided” off-network — that is expected.

Then on the phone: long-press home / Lock Screen → **Add Widget** → **Today's Goals**. Requires a development/device build (not Expo Go). App Group: `group.app.goalnotebook.personal`.

## How to use

Tabs: **Today · Capture · Friends · More**.

1. **More → Settings** — Google account (optional), vision API key (on-device), stake, reminders.
2. **Capture → Plan** — Yesterday / Today / Tomorrow → photo or type 6 goals → confirm.
3. **Today** — day’s list. Debug tools under More → Settings → Debug.
4. **Capture → Proof** — checked notebook photo → confirm.
5. **Friends** — invite, poke, open a friend’s today profile.
6. After midnight (local reminder + open app) — pending → missed + Persely amounts in **More → History**.

**Phase 4 (live auto Persely / bank money) is paused.**

## Docs

- Auth setup: [`docs/SETUP-AUTH.md`](docs/SETUP-AUTH.md)
- Spec: [`docs/SPECIFICATION.md`](docs/SPECIFICATION.md)
