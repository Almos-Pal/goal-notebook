import { STAKE_HUF } from './constants';
import type { DayPlan, Goal, Transfer } from './types';
import type { PaymentProvider } from './payments';

export type EnforceResult = {
  plan: DayPlan;
  transfers: Transfer[];
};

export type EnforcementSummary = {
  enforcedDates: string[];
  transferCount: number;
  totalHuf: number;
  /** Per-date missed counts for notifications */
  byDate: { date: string; missed: number; amount: number }[];
};

function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Mark pending goals as missed and create Persely transfers (via provider).
 * Idempotent: skips goals that already have a transfer with the same key,
 * and skips plans already enforced.
 */
export async function enforceDayPlan(
  plan: DayPlan,
  existingTransfers: Transfer[],
  provider: PaymentProvider,
  stakeHuf = STAKE_HUF,
  nowIso = new Date().toISOString(),
): Promise<EnforceResult> {
  if (plan.enforcedAt) {
    return { plan, transfers: [] };
  }

  const newTransfers: Transfer[] = [];
  const goals: Goal[] = [];

  for (const goal of plan.goals) {
    if (goal.status === 'done') {
      goals.push(goal);
      continue;
    }
    if (goal.status === 'missed') {
      goals.push(goal);
      continue;
    }

    const idempotencyKey = `${plan.date}:${goal.id}`;
    const already = existingTransfers.find((t) => t.idempotencyKey === idempotencyKey);
    if (already) {
      goals.push({ ...goal, status: 'missed' });
      continue;
    }

    const transferId = newId('xfer');
    const result = await provider.transfer({
      amount: stakeHuf,
      currency: 'HUF',
      idempotencyKey,
      memo: `Missed goal ${goal.position}: ${goal.text}`,
    });

    newTransfers.push({
      id: transferId,
      goalId: goal.id,
      dayPlanId: plan.id,
      date: plan.date,
      amount: stakeHuf,
      currency: 'HUF',
      provider: provider.name,
      providerRef: result.providerRef,
      status: result.status,
      idempotencyKey,
      createdAt: nowIso,
    });

    goals.push({ ...goal, status: 'missed' });
  }

  return {
    plan: {
      ...plan,
      goals,
      enforcedAt: nowIso,
    },
    transfers: newTransfers,
  };
}
