# Goal Notebook — Project Specification

Version: 0.6 (draft)  
Last updated: 2026-08-11

## 1. Problem

You already track daily goals on paper. Digital apps are easy to ignore. This product keeps the paper habit and adds a real financial stake: unfinished goals cost money at midnight.

## 2. Product promise

1. Write **exactly 6 goals** for the next day in a notebook.
2. Photograph the page → app OCR → confirm → digital checklist for tomorrow.
3. During / at end of day, **photo proof is the real way to complete**: upload a photo of the notebook with goals checked off; the app marks matching goals `done`.
4. A **debug widget** also allows digital checkboxes (including “check all”) so you can test without photos.
5. At **Europe/Budapest midnight**, every goal still `pending` triggers a **2 500 Ft** move from the linked OTP payment account into the user’s **OTP Persely** (piggy bank).

## 3. Core user loop (happy path)

```text
Evening (Day N) — plan tomorrow
  → Write 6 goals for Day N+1 in notebook
  → Photo of blank/unchecked list
  → OCR → confirm exactly 6 → day plan saved

Day N+1 — do the work
  → Work from paper (and/or glance at digital list in Expo)
  → Optional debug: tap digital checks / “check all” widget

Evening (Day N+1) — prove the day
  → Sit down with notebook: goals checkmarked on paper
  → Upload end-of-day photo of the checked page
  → App recognizes checked items → digital goals show done
  → If all 6 verified done → day complete, no stake

Midnight Europe/Budapest
  → Each still-pending goal → 2 500 Ft → OTP Persely
  → Notify + archive day
```

## 4. Non-goals (v1 core loop)

- Public leaderboards / multi-user households
- Arbitrary goal counts (always 6)
- Replacing the notebook entirely (paper is the source of truth for planning)
- Automated login to bank websites / scraping (forbidden — use official APIs or a safe stub)

Friends (invite, poke, boost, visibility) are specified in [`FRIENDS.md`](FRIENDS.md) and ship as an additive social layer — they do **not** replace proof or Persely stakes.

## 5. Key concepts

| Term | Meaning |
|------|---------|
| Day plan | One calendar day’s set of exactly 6 goals |
| Goal | Single actionable item with status `pending` \| `done` \| `missed` |
| Capture (plan) | Evening photo of the **written** 6 goals (create day plan) |
| Capture (proof) | End-of-day photo of the **checked** notebook page (complete goals) |
| Stake | **2 500 Ft** per unfinished goal (≈ one hour of pay) |
| Source account | Linked OTP HUF payment account (folyószámla) |
| Sink | **OTP Persely** (piggy bank) — not a second folyószámla |
| Debug widget | Digital checkboxes + “check all”; for testing, not the intended daily habit |
| Enforcement job | Runs at midnight Europe/Budapest |
| Max daily penalty | **15 000 Ft** (6 × 2 500) |
| Friend poke | Motivational push to a friend with unfinished today’s goals |
| Friendship boost | Social points when a poke leads to ≥1 completion that day (not money) |

## 6. Functional requirements (step by step)

### Step A — Plan capture & digitize

1. User uploads or camera-captures a notebook photo of tomorrow’s 6 goals.
2. Vision/OCR extracts candidate goal lines.
3. App requires confirmation of **exactly 6** goals before saving.
4. User may edit text before confirm.
5. Original image stored as `Capture(type=plan)`.

### Step B — Completion (photo proof primary)

1. Active day shows 6 digital goals (status + paper text).
2. **Production path:** user uploads end-of-day photo of the notebook with checkmarks (`Capture(type=proof)`).
3. Vision detects which of the 6 lines are checked → marks those goals `done` + timestamp + links proof capture.
4. Review UI: user confirms OCR result before statuses lock for the night (can fix misreads).
5. If proof photo implies all 6 done → day is fully complete.

### Step B2 — Debug digital widget

1. Hidden or clearly labeled **Debug** widget on the day screen.
2. Per-goal digital checkbox + **“Check all”** / **“Uncheck all”**.
3. Digital checks set the same `done` status for local testing and dry-runs.
4. UI must never imply digital check is the intended habit (label: Debug / Dev).
5. Feature flag: `ENABLE_DEBUG_CHECKS` (on in dev builds; off or buried in production).

### Step C — Midnight enforcement

1. Job runs once per day at Europe/Budapest midnight (optional grace — still open).
2. For each `pending` goal → mark `missed` and enqueue **2 500 Ft** to Persely.
3. Execute via payment / Persely adapter (`DryRunProvider` first).
4. Persist transfer receipt/id, status (`pending` \| `succeeded` \| `failed`).
5. Notify user.

### Step D — History & transparency

1. Past days: plan photo, proof photo, goals, outcomes, Persely deposits.
2. Failed transfers visible and retryable (with safety limits).
3. Dry-run mode: log intended Persely deposits, move 0 Ft.

## 7. Business rules

1. Exactly **6** goals per day plan — no more, no less after confirm.
2. One active day plan per calendar day per user.
3. Penalty = `missed_count × 2 500 Ft` (max 15 000 Ft/day) → **OTP Persely**.
4. **Authoritative completion** = confirmed proof photo (checked notebook). Digital checks are debug-only.
5. Enforcement is irrevocable for that day once the job marks goals `missed` and a live deposit succeeds.
6. If no plan capture for tomorrow → no goals → no penalties (empty day is free).
7. Bank credentials and tokens never live in client code or git.
8. No second folyószámla required for v1 sink — Persely only.

## 8. Technical shape (recommended for v1)

Phased so you can ship accountability before real bank rails.

| Layer | Decision |
|-------|----------|
| Client | **Expo (React Native)** mobile app |
| API | Small backend (Node or Python) with auth |
| DB | Postgres (users, day_plans, goals, transfers, captures) |
| OCR | Vision model API (e.g. multimodal LLM) with structured output |
| Jobs | Cron / queue worker at Europe/Budapest midnight |
| Payments | Adapter: `DryRunProvider` → later OTP **Persely** deposit |
| Currency | **HUF** |
| Stake | **2 500 Ft** per missed goal |
| Sink | **OTP Persely** |

### Suggested data model (minimal)

```text
User(id, timezone, stake_amount, source_account_ref, sink_account_ref, ...)
DayPlan(id, user_id, date, capture_id, status)
Goal(id, day_plan_id, position 1-6, text, status, completed_at)
Capture(id, user_id, image_url, raw_ocr_json, created_at)
Transfer(id, user_id, goal_id, amount, currency, provider, provider_ref, status, created_at)
```

## 9. Build phases (implementation order)

### Phase 0 — Spec & tooling ✅ (this folder)

- [x] Project folder
- [x] Specification
- [x] Cursor rules
- [x] Cursor skills
- [x] Resolve open decisions (grace minutes still optional)

### Phase 1 — Digital checklist only (no money) ✅

- [x] Local single-user storage (AsyncStorage)
- [x] Create day plan manually (type 6 goals)
- [x] Debug check-off / check-all widget
- [x] Midnight / on-focus enforcement marks missed
- [x] History view

### Phase 2 — Notebook photos (plan + proof) ✅

- [x] Plan photo capture + confirm 6
- [x] Proof photo + confirm which lines checked
- [x] Store both capture types
- [x] Real vision OCR for plan lines + checkmark detection (OpenAI / Gemini)
- [x] On-device API key in Settings (user confirms OCR before save)

### Phase 3 — Penalty dry-run ✅

- [x] Stake amount setting (Settings, default 2 500 Ft)
- [x] Midnight / past-day enforcement creates Transfer rows via DryRun
- [x] Simulate midnight for today (test dry-run without waiting)
- [x] Alert + local notification when a day closes (emoji copy: amount to send to OTP Persely, or hurray / 0 Ft when clear)
- [x] History shows dry-run totals
- [x] Edit tomorrow’s goals after create (typo fixes keep status)
- [x] Evening local reminders (17:00 finish today’s goals / proof; 20:00 write tomorrow’s six) in `Europe/Budapest`, toggle in Settings
- [x] Generate test list seed only in Settings → Debug (not on Today)

### Auth + cloud

- [x] Google sign-in via Supabase OAuth (Settings → Account)
- [x] Postgres schema + RLS ([`supabase/schema.sql`](../supabase/schema.sql))
- [x] Sync plans / goals / transfers / settings across devices (vision API key stays on-device)
- [x] Expo push token on `profiles`; plan/proof photos → Storage `captures`
- [x] Cloud midnight enforce Edge Function + Expo push with exact Ft (dry-run transfers)
- Setup: [`docs/SETUP-AUTH.md`](SETUP-AUTH.md) · cron: [`supabase/functions/midnight-enforce/README.md`](../supabase/functions/midnight-enforce/README.md)

### Friends (social accountability)

- Spec: [`docs/FRIENDS.md`](FRIENDS.md)
- Invite codes, poke push, friendship boost, goal visibility for friends
- Does not change stake / proof rules

### Phase 4 — Live Persely deposits — **paused**

- Real Persely / OTP adapter behind same interface
- Kill switch, audit log, daily cap 15 000 Ft
- Note: OTP has no personal Persely/auto-transfer API for retail; Open Banking needs a TPP license. Live auto money stays paused until a supported rail exists. No scraping.

### Phase 5 — Hardening

- Encryption, backup, rate limits
- Timezone edge cases, travel
- Proof-of-completion optional mode

## 10. Safety & compliance (hard requirements)

1. **No bank scraping / credential stuffing / OTP interception.** Only user-authorized APIs or manual confirmation flows.
2. Always support a **global kill switch** that disables transfers.
3. Cap daily maximum penalty at **15 000 Ft**.
4. Dry-run default in non-production environments.
5. Clear consent screen before enabling live money mode.
6. Log every transfer attempt immutably.

## 11. Decided vs still open

### Locked in

| # | Decision | Answer |
|---|----------|--------|
| 1 | Stake per missed goal | **2 500 Ft** |
| 2 | Currency | **HUF** |
| 3 | Sink | **OTP Persely** (piggy bank) |
| 4 | Client | **Expo mobile app** |
| 5 | Completion | **Photo proof primary**; digital checks = **debug widget** (incl. check-all) |
| 6 | Timezone | **Europe/Budapest** |
| 8 | OCR ≠ 6 lines | Force manual edit to exactly 6 |

### Still open

| # | Decision | Options |
|---|----------|---------|
| 7 | Grace after midnight? | 0 / 5 / 15 minutes |

### 11.1 Completion model (resolved)

| Mode | Role |
|------|------|
| End-of-day notebook photo | **Real** completion — checkmarks on paper → digital `done` |
| Digital checkbox / check-all | **Debug only** — test enforcement, OCR, UI without photos |

Evening ritual: open the app with the checked notebook, upload the proof photo, confirm the detected checkmarks so the digital list matches the paper “all the way.”

### 11.2 OTP Persely (piggy bank) as sink

OTP **Persely** is a digital piggy bank inside InternetBank / MobilBank ([Persely](https://www.otpbank.hu/portal/hu/persely), [kisokos](https://www.otpbank.hu/portal/hu/ibmb-kisokos/persely)):

- Open under **Megtakarítási lehetőségek → Új persely nyitása**
- Name it e.g. **Célok / Stakes**
- Manual **Pénz befizetése** from the linked folyószámla is **díjmentes**
- Withdrawals back to the linked account are also **díjmentes**
- No second bankszámla needed for this product decision

**App implication:** live mode must deposit into Persely (or the bank’s equivalent transfer API), not open a second folyószámla. Until an official/automation path exists, Phase 3 dry-run simulates Persely deposits; Phase 4 researches bank-supported rails only (no scraping).

### 11.3 Removed: second folyószámla

Earlier idea of a second OTP bankszámla is **out of scope**. Persely replaces it.

## 12. Success metrics

- You capture a plan ≥ 5 nights per week
- You upload a proof photo most evenings before midnight
- Miss rate trends down over 30 days
- Zero unintended Persely deposits
- Time from plan photo → confirmed 6 goals < 60 seconds
- Debug widget never confused with the real habit in production UI

## 13. Next action

1. Reload Expo Go; allow notifications when prompted.
2. Settings → Debug ON → **Generate test list for today** → leave some unchecked → **Simulate midnight**.
3. Expect push + alert with emoji amount to Persely (or hurray if all done).
4. Check History for Persely totals.
5. Plan → save 6 goals → **Save edits** to fix a typo.
6. Auth / cloud DB (Supabase + Google), Storage photos, and true 00:00 server push (Edge Function) are implemented; deploy cron per midnight-enforce README.
7. Friends: run [`supabase/migrations/20260811_friends.sql`](../supabase/migrations/20260811_friends.sql), deploy `friend-poke` Edge Function — see [`FRIENDS.md`](FRIENDS.md).
