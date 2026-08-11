import {
  ENABLE_DEBUG_CHECKS,
  GOAL_COUNT,
  SINK_LABEL,
  STAKE_HUF,
} from './constants';
import type { Capture, DayPlan, Goal, Settings } from './types';

export function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function emptyGoalTexts(): string[] {
  return Array.from({ length: GOAL_COUNT }, () => '');
}

export function buildGoalsFromTexts(texts: string[]): Goal[] {
  if (texts.length !== GOAL_COUNT) {
    throw new Error(`Expected exactly ${GOAL_COUNT} goals`);
  }
  const trimmed = texts.map((t) => t.trim());
  if (trimmed.some((t) => !t)) {
    throw new Error('All 6 goals must be non-empty');
  }
  return trimmed.map((text, i) => ({
    id: createId('goal'),
    position: i + 1,
    text,
    status: 'pending' as const,
  }));
}

/**
 * Update goal texts in place (typo / wording fixes).
 * Keeps ids, status, completion metadata — allowed even after the day is closed.
 */
export function applyGoalTextEdits(plan: DayPlan, texts: string[]): DayPlan {
  if (texts.length !== GOAL_COUNT) {
    throw new Error(`Expected exactly ${GOAL_COUNT} goals`);
  }
  const trimmed = texts.map((t) => t.trim());
  if (trimmed.some((t) => !t)) {
    throw new Error('All 6 goals must be non-empty');
  }
  const sorted = [...plan.goals].sort((a, b) => a.position - b.position);
  if (sorted.length !== GOAL_COUNT) {
    throw new Error('Plan does not have 6 goals');
  }
  const goals = sorted.map((g, i) => ({ ...g, text: trimmed[i], position: i + 1 }));
  return { ...plan, goals };
}

export function createDayPlan(date: string, texts: string[], planCapture?: Capture): DayPlan {
  return {
    id: createId('plan'),
    date,
    goals: buildGoalsFromTexts(texts),
    planCaptureId: planCapture?.id,
  };
}

export function defaultSettings(): Settings {
  return {
    moneyMode: 'dry_run',
    killSwitch: true,
    stakeHuf: STAKE_HUF,
    perselyLabel: SINK_LABEL,
    enableDebugChecks: ENABLE_DEBUG_CHECKS,
    eveningReminders: true,
    midnightReminder: true,
    friendsGoalVisibility: 'count_only',
    visionProvider: 'gemini',
    visionApiKey: '',
  };
}

export function allDone(plan: DayPlan): boolean {
  return plan.goals.every((g) => g.status === 'done');
}

export function missedCount(plan: DayPlan): number {
  return plan.goals.filter((g) => g.status === 'missed').length;
}

export function pendingCount(plan: DayPlan): number {
  return plan.goals.filter((g) => g.status === 'pending').length;
}
