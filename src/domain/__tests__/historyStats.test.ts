import { describe, expect, it } from 'vitest';
import { computeStreak, isPerfectClosedDay, weeklyPerselyTotal } from '../historyStats';
import type { DayPlan, Transfer } from '../types';

function plan(
  date: string,
  opts: { enforced?: boolean; allDone?: boolean },
): DayPlan {
  const allDone = opts.allDone ?? false;
  return {
    id: `plan_${date}`,
    date,
    enforcedAt: opts.enforced ? `${date}T22:00:00.000Z` : undefined,
    goals: Array.from({ length: 6 }, (_, i) => ({
      id: `g${i}`,
      position: i + 1,
      text: `G${i + 1}`,
      status: allDone ? ('done' as const) : ('missed' as const),
    })),
  };
}

describe('historyStats', () => {
  it('detects perfect closed days', () => {
    expect(isPerfectClosedDay(plan('2026-08-01', { enforced: true, allDone: true }))).toBe(true);
    expect(isPerfectClosedDay(plan('2026-08-01', { enforced: true, allDone: false }))).toBe(false);
    expect(isPerfectClosedDay(plan('2026-08-01', { enforced: false, allDone: true }))).toBe(false);
  });

  it('sums weekly Persely totals by date', () => {
    const transfers: Transfer[] = [
      {
        id: '1',
        goalId: 'g',
        dayPlanId: 'p',
        date: '2099-01-01',
        amount: 2500,
        currency: 'HUF',
        provider: 'dry_run',
        providerRef: 'x',
        status: 'succeeded',
        idempotencyKey: 'a',
        createdAt: '2099-01-01T00:00:00.000Z',
      },
      {
        id: '2',
        goalId: 'g',
        dayPlanId: 'p',
        date: '2000-01-01',
        amount: 2500,
        currency: 'HUF',
        provider: 'dry_run',
        providerRef: 'y',
        status: 'succeeded',
        idempotencyKey: 'b',
        createdAt: '2000-01-01T00:00:00.000Z',
      },
    ];
    expect(weeklyPerselyTotal(transfers)).toBe(0);
  });

  it('computeStreak returns 0 without closed perfect days', () => {
    expect(computeStreak({})).toBe(0);
  });
});
