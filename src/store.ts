import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  datesReadyForEnforcement,
  todayBudapest,
  tomorrowBudapest,
} from './domain/dates';
import {
  enforceDayPlan,
  type EnforcementSummary,
} from './domain/enforcement';
import { createProvider } from './domain/payments';
import {
  applyGoalTextEdits,
  createDayPlan,
  createId,
  defaultSettings,
} from './domain/plans';
import { TEST_GOALS_TODAY } from './domain/testGoals';
import type { Capture, DayPlan, Goal, Settings, Transfer } from './domain/types';
import { notifyDryRunEnforcement } from './services/notifications';
import { scheduleCloudSync } from './services/syncTrigger';
import { scheduleWidgetSync } from './services/widgetBridge';
import { tryAwardFriendPokeBoost } from './services/friends';
import { isSupabaseConfigured, supabase } from './services/supabase';

/** Push today's plan into the iOS widget App Group. */
export function bumpWidgets() {
  scheduleWidgetSync({
    getTodayPlan: () => {
      const date = todayBudapest();
      return useAppStore.getState().plans[date];
    },
    setGoalStatus: (date, goalId, status, via) => {
      useAppStore.getState().setGoalStatus(date, goalId, status, via);
    },
  });
}

async function awardBoostIfPoked() {
  if (!isSupabaseConfigured() || !supabase) return;
  try {
    const uid = (await supabase.auth.getUser()).data.user?.id;
    if (!uid) return;
    await tryAwardFriendPokeBoost(uid);
  } catch {
    /* optional */
  }
}

type AppState = {
  settings: Settings;
  plans: Record<string, DayPlan>;
  captures: Record<string, Capture>;
  transfers: Transfer[];
  updateSettings: (patch: Partial<Settings>) => void;
  getPlan: (date: string) => DayPlan | undefined;
  savePlanFromTexts: (
    date: string,
    texts: string[],
    imageUri?: string,
    rawOcrJson?: string,
  ) => DayPlan;
  /** Fix typos on an existing unenforced plan without resetting status. */
  editPlanTexts: (date: string, texts: string[]) => DayPlan;
  seedTodayTestPlan: () => DayPlan;
  setGoalStatus: (
    date: string,
    goalId: string,
    status: Goal['status'],
    via?: Goal['completedVia'],
  ) => void;
  checkAllDebug: (date: string) => void;
  uncheckAllDebug: (date: string) => void;
  applyProof: (
    date: string,
    checked: boolean[],
    imageUri: string,
    rawOcrJson?: string,
  ) => void;
  /** Enforce all days that ended at Budapest midnight (and earlier). */
  runEnforcement: () => Promise<EnforcementSummary>;
  /**
   * Force-close a specific day (used to test “midnight” on today’s open plan).
   * Still dry-run only while moneyMode !== live.
   */
  enforceSpecificDate: (date: string) => Promise<EnforcementSummary>;
};

async function applyEnforcementToDates(
  get: () => AppState,
  set: (partial: Partial<AppState> | ((s: AppState) => Partial<AppState>)) => void,
  dates: string[],
  notify: boolean,
): Promise<EnforcementSummary> {
  const { plans, transfers, settings } = get();
  const provider = createProvider(
    settings.moneyMode,
    settings.moneyMode === 'live' ? settings.killSwitch : false,
  );

  const enforcedDates: string[] = [];
  const byDate: EnforcementSummary['byDate'] = [];
  let transferCount = 0;
  let totalHuf = 0;
  const nextPlans = { ...plans };
  const nextTransfers = [...transfers];

  for (const date of dates) {
    const plan = nextPlans[date];
    if (!plan || plan.enforcedAt) continue;

    const result = await enforceDayPlan(
      plan,
      nextTransfers,
      provider,
      settings.stakeHuf,
    );
    nextPlans[date] = result.plan;
    nextTransfers.push(...result.transfers);
    transferCount += result.transfers.length;
    const amount = result.transfers.reduce((sum, t) => sum + t.amount, 0);
    totalHuf += amount;
    enforcedDates.push(date);
    byDate.push({
      date,
      missed: result.transfers.length,
      amount,
    });
  }

  set({ plans: nextPlans, transfers: nextTransfers });

  if (notify) {
    for (const row of byDate) {
      await notifyDryRunEnforcement({
        date: row.date,
        missedCount: row.missed,
        totalHuf: row.amount,
      });
    }
  }

  return { enforcedDates, transferCount, totalHuf, byDate };
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      settings: defaultSettings(),
      plans: {},
      captures: {},
      transfers: [],

      updateSettings: (patch) => {
        set((s) => ({ settings: { ...s.settings, ...patch } }));
        scheduleCloudSync();
      },

      getPlan: (date) => get().plans[date],

      savePlanFromTexts: (date, texts, imageUri, rawOcrJson) => {
        let planCapture: Capture | undefined;
        if (imageUri) {
          planCapture = {
            id: createId('cap'),
            type: 'plan',
            uri: imageUri,
            createdAt: new Date().toISOString(),
            rawOcrJson,
          };
        }
        const plan = createDayPlan(date, texts, planCapture);
        set((s) => ({
          plans: { ...s.plans, [date]: plan },
          captures: planCapture
            ? { ...s.captures, [planCapture.id]: planCapture }
            : s.captures,
        }));
        scheduleCloudSync();
        bumpWidgets();
        return plan;
      },

      editPlanTexts: (date, texts) => {
        const plan = get().plans[date];
        if (!plan) throw new Error('No plan for this date');
        const updated = applyGoalTextEdits(plan, texts);
        set((s) => ({
          plans: { ...s.plans, [date]: updated },
        }));
        scheduleCloudSync();
        bumpWidgets();
        return updated;
      },

      seedTodayTestPlan: () => {
        const date = todayBudapest();
        return get().savePlanFromTexts(date, [...TEST_GOALS_TODAY]);
      },

      setGoalStatus: (date, goalId, status, via) => {
        const plan = get().plans[date];
        if (!plan || plan.enforcedAt) return;
        const goals = plan.goals.map((g) => {
          if (g.id !== goalId) return g;
          if (status === 'done') {
            return {
              ...g,
              status,
              completedAt: new Date().toISOString(),
              completedVia: via ?? 'debug',
            };
          }
          return {
            ...g,
            status: 'pending' as const,
            completedAt: undefined,
            completedVia: undefined,
          };
        });
        set((s) => ({
          plans: { ...s.plans, [date]: { ...plan, goals } },
        }));
        scheduleCloudSync();
        bumpWidgets();
        if (status === 'done' && date === todayBudapest()) {
          void awardBoostIfPoked();
        }
      },

      checkAllDebug: (date) => {
        const plan = get().plans[date];
        if (!plan || plan.enforcedAt) return;
        const now = new Date().toISOString();
        const goals = plan.goals.map((g) =>
          g.status === 'missed'
            ? g
            : {
                ...g,
                status: 'done' as const,
                completedAt: now,
                completedVia: 'debug' as const,
              },
        );
        set((s) => ({
          plans: { ...s.plans, [date]: { ...plan, goals } },
        }));
        scheduleCloudSync();
        bumpWidgets();
        if (date === todayBudapest()) {
          void awardBoostIfPoked();
        }
      },

      uncheckAllDebug: (date) => {
        const plan = get().plans[date];
        if (!plan || plan.enforcedAt) return;
        const goals = plan.goals.map((g) =>
          g.status === 'missed'
            ? g
            : {
                ...g,
                status: 'pending' as const,
                completedAt: undefined,
                completedVia: undefined,
              },
        );
        set((s) => ({
          plans: { ...s.plans, [date]: { ...plan, goals } },
        }));
        scheduleCloudSync();
        bumpWidgets();
      },

      applyProof: (date, checked, imageUri, rawOcrJson) => {
        const plan = get().plans[date];
        if (!plan || plan.enforcedAt) return;
        if (checked.length !== plan.goals.length) {
          throw new Error('Proof must include a flag per goal');
        }
        const proof: Capture = {
          id: createId('cap'),
          type: 'proof',
          uri: imageUri,
          createdAt: new Date().toISOString(),
          rawOcrJson: rawOcrJson ?? JSON.stringify({ checked }),
        };
        const now = new Date().toISOString();
        const goals = plan.goals.map((g, i) => {
          if (checked[i]) {
            return {
              ...g,
              status: 'done' as const,
              completedAt: now,
              completedVia: 'proof' as const,
            };
          }
          return {
            ...g,
            status: 'pending' as const,
            completedAt: undefined,
            completedVia: undefined,
          };
        });
        set((s) => ({
          captures: { ...s.captures, [proof.id]: proof },
          plans: {
            ...s.plans,
            [date]: { ...plan, goals, proofCaptureId: proof.id },
          },
        }));
        scheduleCloudSync();
        bumpWidgets();
        if (date === todayBudapest() && checked.some(Boolean)) {
          void awardBoostIfPoked();
        }
      },

      runEnforcement: async () => {
        const latest = datesReadyForEnforcement();
        const dates = Object.keys(get().plans)
          .filter((d) => d <= latest && !get().plans[d].enforcedAt)
          .sort();
        const summary = await applyEnforcementToDates(get, set, dates, true);
        scheduleCloudSync();
        bumpWidgets();
        return summary;
      },

      enforceSpecificDate: async (date) => {
        const plan = get().plans[date];
        if (!plan) {
          return { enforcedDates: [], transferCount: 0, totalHuf: 0, byDate: [] };
        }
        if (plan.enforcedAt) {
          return {
            enforcedDates: [],
            transferCount: 0,
            totalHuf: 0,
            byDate: [],
          };
        }
        const summary = await applyEnforcementToDates(get, set, [date], true);
        scheduleCloudSync();
        bumpWidgets();
        return summary;
      },
    }),
    {
      name: 'goal-notebook-v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        settings: s.settings,
        plans: s.plans,
        captures: s.captures,
        transfers: s.transfers,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppState>;
        return {
          ...current,
          ...p,
          settings: { ...defaultSettings(), ...(p.settings ?? {}) },
          plans: p.plans ?? current.plans,
          captures: p.captures ?? current.captures,
          transfers: p.transfers ?? current.transfers,
        };
      },
    },
  ),
);

export function useTodayPlan() {
  const date = todayBudapest();
  return useAppStore((s) => s.plans[date]);
}

export function useTomorrowPlan() {
  const date = tomorrowBudapest();
  return useAppStore((s) => s.plans[date]);
}
