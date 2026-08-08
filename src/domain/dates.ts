import { DateTime } from 'luxon';
import { GRACE_MINUTES, TIMEZONE } from './constants';

type AnyDateTime = DateTime;

/** Calendar date YYYY-MM-DD in Europe/Budapest. */
export function todayBudapest(now: AnyDateTime = DateTime.now()): string {
  return now.setZone(TIMEZONE).toISODate()!;
}

export function tomorrowBudapest(now: AnyDateTime = DateTime.now()): string {
  return now.setZone(TIMEZONE).plus({ days: 1 }).toISODate()!;
}

export function yesterdayBudapest(now: AnyDateTime = DateTime.now()): string {
  return now.setZone(TIMEZONE).minus({ days: 1 }).toISODate()!;
}

export function formatDisplayDate(isoDate: string): string {
  return DateTime.fromISO(isoDate, { zone: TIMEZONE }).toFormat('ccc, d LLL yyyy');
}

/**
 * Latest Budapest calendar date that is fully closed and past the grace window.
 */
export function datesReadyForEnforcement(now: AnyDateTime = DateTime.now()): string {
  const local = now.setZone(TIMEZONE);
  const cutoff = local.startOf('day').plus({ minutes: GRACE_MINUTES });
  if (local < cutoff) {
    return local.minus({ days: 2 }).toISODate()!;
  }
  return local.minus({ days: 1 }).toISODate()!;
}

/** All dates from `fromInclusive` through `throughInclusive` (ISO dates). */
export function eachDateInclusive(from: string, through: string): string[] {
  let cursor = DateTime.fromISO(from, { zone: TIMEZONE });
  const end = DateTime.fromISO(through, { zone: TIMEZONE });
  const out: string[] = [];
  while (cursor.isValid && end.isValid && cursor <= end) {
    out.push(cursor.toISODate()!);
    cursor = cursor.plus({ days: 1 });
  }
  return out;
}

export function isPastEnforceableDate(date: string, now: AnyDateTime = DateTime.now()): boolean {
  const latest = datesReadyForEnforcement(now);
  return date <= latest;
}
