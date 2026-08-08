import { DateTime } from 'luxon';
import { TIMEZONE } from './constants';
import type { DayPlan, Transfer } from './types';

export function isPerfectClosedDay(plan: DayPlan | undefined): boolean {
  if (!plan?.enforcedAt) return false;
  return plan.goals.length === 6 && plan.goals.every((g) => g.status === 'done');
}

/** Consecutive perfect closed days ending today (or yesterday if today still open). */
export function computeStreak(plans: Record<string, DayPlan>): number {
  let cursor = DateTime.now().setZone(TIMEZONE).startOf('day');
  const todayKey = cursor.toISODate();
  if (todayKey && !isPerfectClosedDay(plans[todayKey])) {
    cursor = cursor.minus({ days: 1 });
  }

  let streak = 0;
  for (let i = 0; i < 400; i += 1) {
    const key = cursor.toISODate();
    if (!key || !isPerfectClosedDay(plans[key])) break;
    streak += 1;
    cursor = cursor.minus({ days: 1 });
  }
  return streak;
}

/** Sum of transfer amounts in the last 7 Budapest calendar days (including today). */
export function weeklyPerselyTotal(transfers: Transfer[]): number {
  const today = DateTime.now().setZone(TIMEZONE).startOf('day');
  const start = today.minus({ days: 6 }).toISODate();
  const end = today.toISODate();
  if (!start || !end) return 0;
  return transfers
    .filter((t) => t.date >= start && t.date <= end)
    .reduce((sum, t) => sum + t.amount, 0);
}
