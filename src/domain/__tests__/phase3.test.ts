import { describe, expect, it } from 'vitest';
import { STAKE_HUF } from '../constants';
import { enforceDayPlan } from '../enforcement';
import { DryRunProvider } from '../payments';
import { applyGoalTextEdits, createDayPlan } from '../plans';

describe('applyGoalTextEdits', () => {
  it('updates wording but keeps goal ids and status', () => {
    const plan = createDayPlan('2026-08-09', ['A', 'B', 'C', 'D', 'E', 'F']);
    plan.goals[0].status = 'done';
    const id0 = plan.goals[0].id;
    const edited = applyGoalTextEdits(plan, ['Alpha', 'B', 'C', 'D', 'E', 'F']);
    expect(edited.goals[0].id).toBe(id0);
    expect(edited.goals[0].text).toBe('Alpha');
    expect(edited.goals[0].status).toBe('done');
  });

  it('allows wording edits after enforcement (keeps status)', () => {
    const plan = createDayPlan('2026-08-09', ['A', 'B', 'C', 'D', 'E', 'F']);
    plan.enforcedAt = 'x';
    plan.goals[1].status = 'missed';
    const edited = applyGoalTextEdits(plan, ['A', '10k lépés', 'C', 'D', 'E', 'F']);
    expect(edited.goals[1].text).toBe('10k lépés');
    expect(edited.goals[1].status).toBe('missed');
    expect(edited.enforcedAt).toBe('x');
  });
});

describe('enforceDayPlan dry-run amounts', () => {
  it('charges stakeHuf per pending goal', async () => {
    const plan = createDayPlan('2026-08-08', ['A', 'B', 'C', 'D', 'E', 'F']);
    plan.goals[0].status = 'done';
    const result = await enforceDayPlan(plan, [], new DryRunProvider(), 2500);
    expect(result.transfers).toHaveLength(5);
    expect(result.transfers.reduce((s, t) => s + t.amount, 0)).toBe(5 * STAKE_HUF);
    expect(result.plan.enforcedAt).toBeTruthy();
  });
});
