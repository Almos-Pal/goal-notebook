import { ExtensionStorage } from '@bacons/apple-targets';
import { AppState, Platform, type AppStateStatus, type NativeEventSubscription } from 'react-native';
import { todayBudapest } from '../domain/dates';
import type { DayPlan, Goal } from '../domain/types';
import GoalWidgetStorage from '../../modules/goal-widget-storage';

export const WIDGET_APP_GROUP = 'group.app.goalnotebook.personal';
const SNAPSHOT_KEY = 'todaySnapshot';
const PENDING_KEY = 'pendingToggles';
const SNAPSHOT_FILE = 'todaySnapshot.json';
const WIDGET_KIND = 'GoalTodayWidget';

export type WidgetGoalStatus = Goal['status'];

export type WidgetSnapshotGoal = {
  id: string;
  text: string;
  status: WidgetGoalStatus | string;
};

export type WidgetSnapshot = {
  date: string;
  goals: WidgetSnapshotGoal[];
  updatedAt: string;
  revision: number;
};

export type PendingToggle = {
  goalId: string;
  status: string;
  date: string;
  at: string;
};

type ApplyToggle = (
  date: string,
  goalId: string,
  status: Goal['status'],
  via: Goal['completedVia'],
) => void;

let baconStorage: ExtensionStorage | null = null;
let syncTimer: ReturnType<typeof setTimeout> | null = null;
let lastWritten = '';
let suppressWidgetSync = false;

function getBaconStorage(): ExtensionStorage | null {
  if (Platform.OS !== 'ios') return null;
  if (!baconStorage) baconStorage = new ExtensionStorage(WIDGET_APP_GROUP);
  return baconStorage;
}

function parseJson<T>(raw: string | null | undefined): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function readWidgetSnapshot(): WidgetSnapshot | null {
  if (Platform.OS !== 'ios') return null;
  if (GoalWidgetStorage) {
    const fromNative = GoalWidgetStorage.getSnapshot(WIDGET_APP_GROUP, SNAPSHOT_FILE);
    const parsed = parseJson<WidgetSnapshot>(fromNative);
    if (parsed) return parsed;
  }
  const s = getBaconStorage();
  return parseJson<WidgetSnapshot>(s?.get(SNAPSHOT_KEY) ?? null);
}

export function readPendingToggles(): PendingToggle[] {
  if (Platform.OS !== 'ios') return [];
  if (GoalWidgetStorage) {
    const fromNative = GoalWidgetStorage.getPending(WIDGET_APP_GROUP);
    const parsed = parseJson<PendingToggle[]>(fromNative);
    if (parsed) return parsed;
  }
  const s = getBaconStorage();
  return parseJson<PendingToggle[]>(s?.get(PENDING_KEY) ?? null) ?? [];
}

function clearPendingToggles(): void {
  if (Platform.OS !== 'ios') return;
  if (GoalWidgetStorage) {
    GoalWidgetStorage.setPending('[]', WIDGET_APP_GROUP);
  }
  getBaconStorage()?.set(PENDING_KEY, '[]');
}

/** Apply widget taps into the zustand store (debug / intent status). */
export function applyPendingWidgetToggles(apply: ApplyToggle): number {
  const pending = readPendingToggles();
  if (pending.length === 0) return 0;
  suppressWidgetSync = true;
  try {
    for (const item of pending) {
      if (item.status !== 'done' && item.status !== 'pending') continue;
      apply(item.date, item.goalId, item.status, 'debug');
    }
    clearPendingToggles();
  } finally {
    suppressWidgetSync = false;
  }
  return pending.length;
}

export function writeWidgetSnapshot(plan: DayPlan | undefined): void {
  if (Platform.OS !== 'ios') return;

  const date = todayBudapest();
  const existing = readWidgetSnapshot();
  const goals =
    plan && plan.date === date
      ? plan.goals.map((g) => ({
          id: g.id,
          text: g.text,
          status: g.status,
        }))
      : [];

  const snapshot: WidgetSnapshot = {
    date,
    goals,
    updatedAt: new Date().toISOString(),
    revision: (existing?.revision ?? 0) + 1,
  };

  const raw = JSON.stringify(snapshot);
  if (raw === lastWritten) return;
  lastWritten = raw;

  let wrote = false;
  if (GoalWidgetStorage) {
    wrote = GoalWidgetStorage.setSnapshot(raw, WIDGET_APP_GROUP, SNAPSHOT_FILE);
    GoalWidgetStorage.reloadWidgets(WIDGET_KIND);
  }

  // Fallback / dual-write via bacon ExtensionStorage when linked.
  try {
    getBaconStorage()?.set(SNAPSHOT_KEY, raw);
    ExtensionStorage.reloadWidget(WIDGET_KIND);
    wrote = true;
  } catch {
    /* optional */
  }

  if (!wrote && __DEV__) {
    console.warn('[widgetBridge] could not write App Group snapshot');
  }
}

/**
 * Pull widget pending toggles, then push authoritative today plan to the App Group.
 * Call after store mutations and when the app becomes active.
 */
export function syncWidgetsFromStore(opts: {
  getTodayPlan: () => DayPlan | undefined;
  setGoalStatus: ApplyToggle;
}): void {
  if (Platform.OS !== 'ios') return;
  applyPendingWidgetToggles(opts.setGoalStatus);
  writeWidgetSnapshot(opts.getTodayPlan());
}

export function scheduleWidgetSync(opts: {
  getTodayPlan: () => DayPlan | undefined;
  setGoalStatus: ApplyToggle;
}): void {
  if (Platform.OS !== 'ios' || suppressWidgetSync) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    syncWidgetsFromStore(opts);
  }, 120);
}

/** Keep App Group in sync when returning to foreground. */
export function subscribeWidgetAppState(opts: {
  getTodayPlan: () => DayPlan | undefined;
  setGoalStatus: ApplyToggle;
}): () => void {
  if (Platform.OS !== 'ios') return () => undefined;

  const onChange = (state: AppStateStatus) => {
    if (state === 'active') {
      syncWidgetsFromStore(opts);
    }
  };

  const sub: NativeEventSubscription = AppState.addEventListener('change', onChange);
  syncWidgetsFromStore(opts);
  return () => sub.remove();
}
