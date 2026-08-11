import type { Capture, DayPlan, Settings, Transfer } from '../domain/types';
import {
  mergeCaptureMaps,
  mergeDayPlans,
  mergePlanMaps,
  mergeTransfers,
  plansForSync,
  transfersForSync,
} from '../domain/planMerge';
import { signedUrlForStoragePath, uploadCaptureToStorage } from './captureStorage';
import { isSupabaseConfigured, supabase } from './supabase';

export {
  mergeCaptureMaps,
  mergeDayPlans,
  mergePlanMaps,
  mergeTransfers,
  plansForSync,
  transfersForSync,
};

type SyncPayload = {
  settings: Settings;
  plans: Record<string, DayPlan>;
  captures: Record<string, Capture>;
  transfers: Transfer[];
};

type RemoteGoalRow = {
  id: string;
  day_plan_id: string;
  position: number;
  text: string;
  status: DayPlan['goals'][number]['status'];
  completed_at: string | null;
  completed_via: DayPlan['goals'][number]['completedVia'] | null;
};

type RemotePlanRow = {
  id: string;
  date: string;
  plan_capture_id: string | null;
  proof_capture_id: string | null;
  enforced_at: string | null;
};

type RemoteCaptureRow = {
  id: string;
  type: Capture['type'];
  uri: string;
  created_at: string;
  raw_ocr_json: string | null;
  storage_path: string | null;
};

/** Upload local file captures that are not yet in Storage; mutate capture map in place. */
export async function ensureCapturesUploaded(
  captures: Record<string, Capture>,
): Promise<Record<string, Capture>> {
  if (!isSupabaseConfigured() || !supabase) return captures;
  const next = { ...captures };

  for (const capture of Object.values(captures)) {
    if (capture.storagePath) continue;
    if (!capture.uri || capture.uri.startsWith('http')) continue;
    try {
      const uploaded = await uploadCaptureToStorage({
        captureId: capture.id,
        localUri: capture.uri,
      });
      if (!uploaded) continue;
      next[capture.id] = {
        ...capture,
        storagePath: uploaded.storagePath,
        uri: uploaded.signedUrl,
      };
    } catch {
      /* keep local URI; sync metadata anyway */
    }
  }
  return next;
}

/**
 * Push local notebook state to Supabase for the signed-in user.
 * Vision API key is never uploaded.
 * Returns captures after Storage upload (signed URLs / paths).
 */
export async function pushLocalStateToCloud(
  payload: SyncPayload,
): Promise<Record<string, Capture> | void> {
  if (!isSupabaseConfigured() || !supabase) return;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const captures = await ensureCapturesUploaded(payload.captures);

  const { visionApiKey: _omit, ...settingsSafe } = payload.settings;
  void _omit;

  const { error: settingsError } = await supabase.from('user_settings').upsert({
    user_id: user.id,
    money_mode: settingsSafe.moneyMode,
    kill_switch: settingsSafe.killSwitch,
    stake_huf: settingsSafe.stakeHuf,
    persely_label: settingsSafe.perselyLabel,
    enable_debug_checks: settingsSafe.enableDebugChecks,
    evening_reminders: settingsSafe.eveningReminders,
    friends_goal_visibility: settingsSafe.friendsGoalVisibility ?? 'count_only',
    vision_provider: settingsSafe.visionProvider,
    updated_at: new Date().toISOString(),
  });
  if (settingsError) throw settingsError;

  const planRows = Object.values(payload.plans).map((p) => ({
    id: p.id,
    user_id: user.id,
    date: p.date,
    plan_capture_id: p.planCaptureId ?? null,
    proof_capture_id: p.proofCaptureId ?? null,
    enforced_at: p.enforcedAt ?? null,
    updated_at: new Date().toISOString(),
  }));

  if (planRows.length > 0) {
    const { error } = await supabase.from('day_plans').upsert(planRows);
    if (error) throw error;
  }

  const goalRows = Object.values(payload.plans).flatMap((p) =>
    p.goals.map((g) => ({
      id: g.id,
      user_id: user.id,
      day_plan_id: p.id,
      position: g.position,
      text: g.text,
      status: g.status,
      completed_at: g.completedAt ?? null,
      completed_via: g.completedVia ?? null,
    })),
  );
  if (goalRows.length > 0) {
    const { error } = await supabase.from('goals').upsert(goalRows);
    if (error) throw error;
  }

  const captureRows = Object.values(captures).map((c) => ({
    id: c.id,
    user_id: user.id,
    type: c.type,
    uri: c.uri,
    storage_path: c.storagePath ?? null,
    created_at: c.createdAt,
    raw_ocr_json: c.rawOcrJson ?? null,
  }));
  if (captureRows.length > 0) {
    const { error } = await supabase.from('captures').upsert(captureRows);
    if (error) throw error;
  }

  const transferRows = payload.transfers.map((t) => ({
    id: t.id,
    user_id: user.id,
    goal_id: t.goalId,
    day_plan_id: t.dayPlanId,
    date: t.date,
    amount: t.amount,
    currency: t.currency,
    provider: t.provider,
    provider_ref: t.providerRef,
    status: t.status,
    idempotency_key: t.idempotencyKey,
    created_at: t.createdAt,
  }));
  if (transferRows.length > 0) {
    const { error } = await supabase.from('transfers').upsert(transferRows);
    if (error) throw error;
  }

  return captures;
}

/** Pull cloud state; returns null if nothing remote yet. */
export async function pullCloudState(): Promise<SyncPayload | null> {
  if (!isSupabaseConfigured() || !supabase) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: settingsRow } = await supabase
    .from('user_settings')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  const { data: planRows } = await supabase
    .from('day_plans')
    .select('*')
    .eq('user_id', user.id);

  if (!settingsRow && (!planRows || planRows.length === 0)) {
    return null;
  }

  const planIds = (planRows ?? []).map((p: RemotePlanRow) => p.id);
  const { data: goalRows } = planIds.length
    ? await supabase.from('goals').select('*').in('day_plan_id', planIds)
    : { data: [] as RemoteGoalRow[] };

  const { data: captureRows } = await supabase
    .from('captures')
    .select('*')
    .eq('user_id', user.id);

  const { data: transferRows } = await supabase
    .from('transfers')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true });

  const goalsByPlan = new Map<string, DayPlan['goals']>();
  for (const g of (goalRows ?? []) as RemoteGoalRow[]) {
    const list = goalsByPlan.get(g.day_plan_id) ?? [];
    list.push({
      id: g.id,
      position: g.position,
      text: g.text,
      status: g.status,
      completedAt: g.completed_at ?? undefined,
      completedVia: g.completed_via ?? undefined,
    });
    goalsByPlan.set(g.day_plan_id, list);
  }

  const plans: Record<string, DayPlan> = {};
  for (const p of (planRows ?? []) as RemotePlanRow[]) {
    const goals = (goalsByPlan.get(p.id) ?? []).sort((a, b) => a.position - b.position);
    plans[p.date] = {
      id: p.id,
      date: p.date,
      goals,
      planCaptureId: p.plan_capture_id ?? undefined,
      proofCaptureId: p.proof_capture_id ?? undefined,
      enforcedAt: p.enforced_at ?? undefined,
    };
  }

  const captures: Record<string, Capture> = {};
  for (const c of (captureRows ?? []) as RemoteCaptureRow[]) {
    let uri = c.uri;
    if (c.storage_path) {
      const signed = await signedUrlForStoragePath(c.storage_path);
      if (signed) uri = signed;
    }
    captures[c.id] = {
      id: c.id,
      type: c.type,
      uri,
      createdAt: c.created_at,
      rawOcrJson: c.raw_ocr_json ?? undefined,
      storagePath: c.storage_path ?? undefined,
    };
  }

  const transfers: Transfer[] = (transferRows ?? []).map((t) => ({
    id: t.id,
    goalId: t.goal_id,
    dayPlanId: t.day_plan_id,
    date: t.date,
    amount: t.amount,
    currency: t.currency,
    provider: t.provider,
    providerRef: t.provider_ref,
    status: t.status,
    idempotencyKey: t.idempotency_key,
    createdAt: t.created_at,
  }));

  const settings: Settings = settingsRow
    ? {
        moneyMode: settingsRow.money_mode,
        killSwitch: settingsRow.kill_switch,
        stakeHuf: settingsRow.stake_huf,
        perselyLabel: settingsRow.persely_label,
        enableDebugChecks: settingsRow.enable_debug_checks,
        eveningReminders: settingsRow.evening_reminders,
        midnightReminder: true,
        friendsGoalVisibility:
          settingsRow.friends_goal_visibility === 'full_text' ? 'full_text' : 'count_only',
        visionProvider: settingsRow.vision_provider,
        visionApiKey: '', // never stored in cloud
      }
    : {
        moneyMode: 'dry_run',
        killSwitch: true,
        stakeHuf: 2500,
        perselyLabel: 'OTP Persely',
        enableDebugChecks: false,
        eveningReminders: true,
        midnightReminder: true,
        friendsGoalVisibility: 'count_only',
        visionProvider: 'gemini',
        visionApiKey: '',
      };

  return { settings, plans, captures, transfers };
}
