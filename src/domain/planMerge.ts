import type { Capture, DayPlan, Goal, Transfer } from './types';

const GOAL_RANK: Record<Goal['status'], number> = {
  pending: 1,
  done: 2,
  missed: 3,
};

function preferGoal(a: Goal, b: Goal): Goal {
  if (GOAL_RANK[b.status] !== GOAL_RANK[a.status]) {
    return GOAL_RANK[b.status] > GOAL_RANK[a.status] ? b : a;
  }
  const aDone = a.completedAt ?? '';
  const bDone = b.completedAt ?? '';
  if (bDone !== aDone) return bDone > aDone ? b : a;
  // Same status: keep `a` (local-first) so wording edits survive stale cloud pulls.
  return a;
}

function mergeGoalLists(a: Goal[], b: Goal[]): Goal[] {
  const byPos = new Map<number, Goal>();
  for (const g of [...a, ...b]) {
    const prev = byPos.get(g.position);
    byPos.set(g.position, prev ? preferGoal(prev, g) : g);
  }
  return [...byPos.values()].sort((x, y) => x.position - y.position);
}

function preferCaptureUri(a?: Capture, b?: Capture): Capture | undefined {
  if (!a) return b;
  if (!b) return a;
  const score = (c: Capture) =>
    (c.storagePath ? 4 : 0) + (c.uri.startsWith('http') ? 2 : 0) + (c.rawOcrJson ? 1 : 0);
  return score(b) >= score(a) ? { ...a, ...b, uri: b.uri || a.uri } : { ...b, ...a, uri: a.uri || b.uri };
}

/** Merge two devices' plan for the same date (done/missed win over pending). */
export function mergeDayPlans(local: DayPlan, remote: DayPlan): DayPlan {
  const goals = mergeGoalLists(local.goals, remote.goals);
  return {
    id: remote.enforcedAt && !local.enforcedAt ? remote.id : local.id || remote.id,
    date: local.date,
    goals,
    planCaptureId: local.planCaptureId ?? remote.planCaptureId,
    proofCaptureId: local.proofCaptureId ?? remote.proofCaptureId,
    enforcedAt: local.enforcedAt ?? remote.enforcedAt,
  };
}

export function mergePlanMaps(
  local: Record<string, DayPlan>,
  remote: Record<string, DayPlan>,
): Record<string, DayPlan> {
  const dates = new Set([...Object.keys(local), ...Object.keys(remote)]);
  const out: Record<string, DayPlan> = {};
  for (const date of dates) {
    const L = local[date];
    const R = remote[date];
    if (L && R) out[date] = mergeDayPlans(L, R);
    else out[date] = (L ?? R)!;
  }
  return out;
}

export function mergeCaptureMaps(
  local: Record<string, Capture>,
  remote: Record<string, Capture>,
): Record<string, Capture> {
  const ids = new Set([...Object.keys(local), ...Object.keys(remote)]);
  const out: Record<string, Capture> = {};
  for (const id of ids) {
    const merged = preferCaptureUri(local[id], remote[id]);
    if (merged) out[id] = merged;
  }
  return out;
}

export function mergeTransfers(local: Transfer[], remote: Transfer[]): Transfer[] {
  const byKey = new Map<string, Transfer>();
  for (const t of local) byKey.set(t.idempotencyKey, t);
  for (const t of remote) byKey.set(t.idempotencyKey, t);
  return [...byKey.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Cloud stake log wins when present (drops AsyncStorage ghost totals). */
export function transfersForSync(local: Transfer[], remote: Transfer[]): Transfer[] {
  if (remote.length > 0) return [...remote].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return local;
}

/** Drop local-only days when cloud already has plans. */
export function plansForSync(
  local: Record<string, DayPlan>,
  remote: Record<string, DayPlan>,
): Record<string, DayPlan> {
  if (Object.keys(remote).length === 0) return local;
  const localOverlap: Record<string, DayPlan> = {};
  for (const date of Object.keys(local)) {
    if (remote[date]) localOverlap[date] = local[date];
  }
  return mergePlanMaps(localOverlap, remote);
}
