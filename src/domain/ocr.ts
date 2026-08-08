import { GOAL_COUNT } from './constants';

export type PlanOcrResult = {
  goals: string[];
  raw: unknown;
};

export type ProofOcrResult = {
  checked: boolean[];
  raw: unknown;
};

export class OcrError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OcrError';
  }
}

/** Pull the first JSON object from a model reply (handles markdown fences). */
export function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new OcrError('Model did not return valid JSON');
  }
}

export function normalizePlanGoals(raw: unknown): string[] {
  if (!raw || typeof raw !== 'object') {
    throw new OcrError('Invalid plan OCR payload');
  }
  const goals = (raw as { goals?: unknown }).goals;
  if (!Array.isArray(goals)) {
    throw new OcrError('Plan OCR missing goals array');
  }
  const cleaned = goals
    .map((g) => (typeof g === 'string' ? g.trim() : ''))
    .filter(Boolean);

  if (cleaned.length === GOAL_COUNT) return cleaned;

  // Pad or trim to exactly 6 for the confirm UI (user must fill empties).
  const out = cleaned.slice(0, GOAL_COUNT);
  while (out.length < GOAL_COUNT) out.push('');
  return out;
}

export function normalizeProofChecked(raw: unknown, expectedLength = GOAL_COUNT): boolean[] {
  if (!raw || typeof raw !== 'object') {
    throw new OcrError('Invalid proof OCR payload');
  }
  const checked = (raw as { checked?: unknown }).checked;
  if (!Array.isArray(checked)) {
    throw new OcrError('Proof OCR missing checked array');
  }
  const bools = checked.map((v) => Boolean(v));
  if (bools.length === expectedLength) return bools;
  const out = bools.slice(0, expectedLength);
  while (out.length < expectedLength) out.push(false);
  return out;
}

export function planOcrPrompt(): string {
  return [
    'You read a handwritten notebook page listing daily goals.',
    `Extract exactly ${GOAL_COUNT} goal lines, top to bottom.`,
    'Ignore titles, dates, doodles, and unchecked boxes — only the goal text.',
    'If you find fewer than 6, return what you found; if more, return the first 6.',
    'Respond with JSON only, no markdown:',
    '{"goals":["...","...","...","...","...","..."]}',
  ].join(' ');
}

export function proofOcrPrompt(goals: string[]): string {
  const listed = goals.map((g, i) => `${i + 1}. ${g}`).join('\n');
  return [
    'You see a notebook photo of these known goals (same order):',
    listed,
    'Decide for each whether it appears checked / crossed off / marked done on the page.',
    `Return a boolean array of length ${goals.length} in the same order.`,
    'Respond with JSON only, no markdown:',
    '{"checked":[true,false,true,true,false,true]}',
  ].join('\n');
}
