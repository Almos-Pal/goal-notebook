import { describe, expect, it } from 'vitest';
import { mergeDayPlans } from '../planMerge';
import { createDayPlan } from '../plans';

describe('mergeDayPlans wording', () => {
  it('keeps local goal text when status matches (stale cloud must not wipe edits)', () => {
    const local = createDayPlan('2026-08-09', ['10k', 'push', 'ebéd', 'biblia', 'munka', 'szoba']);
    const remote = createDayPlan('2026-08-09', ['old', 'push', 'ebéd', 'biblia', 'munka', 'szoba']);
    // Align ids/status so only text differs
    remote.goals = remote.goals.map((g, i) => ({
      ...g,
      id: local.goals[i].id,
      status: local.goals[i].status,
    }));
    const merged = mergeDayPlans(local, remote);
    expect(merged.goals[0].text).toBe('10k');
  });

  it('still prefers missed/done over pending from either side', () => {
    const local = createDayPlan('2026-08-09', ['A', 'B', 'C', 'D', 'E', 'F']);
    const remote = createDayPlan('2026-08-09', ['A', 'B', 'C', 'D', 'E', 'F']);
    remote.goals = remote.goals.map((g, i) => ({ ...g, id: local.goals[i].id }));
    remote.goals[0] = { ...remote.goals[0], status: 'done', completedAt: '2026-08-09T12:00:00.000Z' };
    const merged = mergeDayPlans(local, remote);
    expect(merged.goals[0].status).toBe('done');
  });
});
