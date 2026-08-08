import { describe, expect, it } from 'vitest';
import {
  extractJsonObject,
  normalizePlanGoals,
  normalizeProofChecked,
} from '../ocr';

describe('extractJsonObject', () => {
  it('parses plain JSON', () => {
    expect(extractJsonObject('{"goals":["a"]}')).toEqual({ goals: ['a'] });
  });

  it('parses fenced JSON', () => {
    expect(extractJsonObject('```json\n{"checked":[true,false]}\n```')).toEqual({
      checked: [true, false],
    });
  });
});

describe('normalizePlanGoals', () => {
  it('returns exactly 6 goals when given 6', () => {
    const goals = normalizePlanGoals({
      goals: ['a', 'b', 'c', 'd', 'e', 'f'],
    });
    expect(goals).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  });

  it('pads short lists with empty strings for the confirm UI', () => {
    const goals = normalizePlanGoals({ goals: ['only', 'two'] });
    expect(goals).toHaveLength(6);
    expect(goals[0]).toBe('only');
    expect(goals[5]).toBe('');
  });

  it('trims extras beyond 6', () => {
    const goals = normalizePlanGoals({
      goals: ['1', '2', '3', '4', '5', '6', '7'],
    });
    expect(goals).toEqual(['1', '2', '3', '4', '5', '6']);
  });
});

describe('normalizeProofChecked', () => {
  it('normalizes booleans to length 6', () => {
    expect(normalizeProofChecked({ checked: [1, 0, true, false, 'x', null] })).toEqual([
      true,
      false,
      true,
      false,
      true,
      false,
    ]);
  });
});
