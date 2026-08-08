import { describe, expect, it } from 'vitest';
import { DateTime } from 'luxon';
import { GOAL_COUNT, STAKE_HUF } from '../constants';
import { isPastEnforceableDate, todayBudapest } from '../dates';
import { enforceDayPlan } from '../enforcement';
import { DryRunProvider } from '../payments';
import { buildGoalsFromTexts, createDayPlan } from '../plans';

describe('buildGoalsFromTexts', () => {
  it('requires exactly 6 non-empty goals', () => {
    expect(() => buildGoalsFromTexts(['a', 'b'])).toThrow();
    expect(() => buildGoalsFromTexts(Array(6).fill(''))).toThrow();
    const goals = buildGoalsFromTexts(['1', '2', '3', '4', '5', '6']);
    expect(goals).toHaveLength(GOAL_COUNT);
    expect(goals[0].position).toBe(1);
    expect(goals[0].status).toBe('pending');
  });
});

describe('enforceDayPlan', () => {
  it('marks pending as missed and creates dry-run transfers', async () => {
    const plan = createDayPlan('2026-08-07', ['A', 'B', 'C', 'D', 'E', 'F']);
    plan.goals[0].status = 'done';
    const result = await enforceDayPlan(
      plan,
      [],
      new DryRunProvider(),
      STAKE_HUF,
      '2026-08-08T00:01:00.000Z',
    );
    expect(result.plan.enforcedAt).toBeTruthy();
    expect(result.plan.goals.filter((g) => g.status === 'missed')).toHaveLength(5);
    expect(result.transfers).toHaveLength(5);
    expect(result.transfers.every((t) => t.amount === STAKE_HUF)).toBe(true);
    expect(result.transfers.every((t) => t.provider === 'dry_run')).toBe(true);
  });

  it('is idempotent when already enforced', async () => {
    const plan = createDayPlan('2026-08-07', ['A', 'B', 'C', 'D', 'E', 'F']);
    plan.enforcedAt = 'already';
    const result = await enforceDayPlan(plan, [], new DryRunProvider());
    expect(result.transfers).toHaveLength(0);
  });

  it('skips goals that already have an idempotency key', async () => {
    const plan = createDayPlan('2026-08-07', ['A', 'B', 'C', 'D', 'E', 'F']);
    const existing = [
      {
        id: 'x',
        goalId: plan.goals[0].id,
        dayPlanId: plan.id,
        date: plan.date,
        amount: STAKE_HUF,
        currency: 'HUF' as const,
        provider: 'dry_run' as const,
        providerRef: 'dry',
        status: 'succeeded' as const,
        idempotencyKey: `${plan.date}:${plan.goals[0].id}`,
        createdAt: 't',
      },
    ];
    const result = await enforceDayPlan(plan, existing, new DryRunProvider());
    expect(result.transfers).toHaveLength(5);
    expect(result.plan.goals[0].status).toBe('missed');
  });
});

describe('dates', () => {
  it('todayBudapest returns ISO date', () => {
    expect(todayBudapest()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('treats yesterday as enforceable after midnight', () => {
    const mondayNoon = DateTime.fromISO('2026-08-10T12:00:00', {
      zone: 'Europe/Budapest',
    });
    expect(isPastEnforceableDate('2026-08-09', mondayNoon)).toBe(true);
    expect(isPastEnforceableDate('2026-08-10', mondayNoon)).toBe(false);
  });
});
