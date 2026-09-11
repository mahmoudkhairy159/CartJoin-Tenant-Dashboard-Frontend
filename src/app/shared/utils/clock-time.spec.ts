import { describe, expect, it } from 'vitest';

import {
  clockMinutes,
  clockRangeMinutes,
  formatClockTime,
  formatDuration,
  isWithinClockRange,
  normalizeClockTime,
} from './clock-time';

describe('normalizeClockTime', () => {
  it('accepts the documented `H:i` and `H:i:s` forms', () => {
    expect(normalizeClockTime('9:00')).toBe('09:00');
    expect(normalizeClockTime('09:00')).toBe('09:00');
    expect(normalizeClockTime('17:30:00')).toBe('17:30');
  });

  /*
   * The regression this util exists for: `WorkingHourSlot` casts its columns to
   * `datetime`, so the resource serialises a Carbon instance and the wire value
   * is a full ISO timestamp carrying a meaningless date and `Z`.
   */
  it('reads the clock component out of the platform ISO form', () => {
    expect(normalizeClockTime('2026-08-22T09:00:00.000000Z')).toBe('09:00');
    expect(normalizeClockTime('2026-08-22T17:00:00.000000Z')).toBe('17:00');
  });

  it('does not match on the date fragment', () => {
    // `08-22` must not be read as 08:22 — the anchor is start-of-string or `T`.
    expect(normalizeClockTime('2026-08-22T14:05:00.000000Z')).toBe('14:05');
  });

  it('returns empty for absent or unparseable values', () => {
    expect(normalizeClockTime(null)).toBe('');
    expect(normalizeClockTime(undefined)).toBe('');
    expect(normalizeClockTime('')).toBe('');
    expect(normalizeClockTime('closed')).toBe('');
    expect(normalizeClockTime('26:00')).toBe('');
  });
});

describe('clockMinutes', () => {
  it('counts minutes since midnight', () => {
    expect(clockMinutes('00:00')).toBe(0);
    expect(clockMinutes('09:30')).toBe(570);
    expect(clockMinutes('2026-08-22T23:59:00.000000Z')).toBe(1439);
    expect(clockMinutes('nope')).toBeNull();
  });
});

describe('formatClockTime', () => {
  /*
   * `new Date('…T09:00:00Z')` would shift by the runner's zone offset; the
   * assertion below is what pins the value to the stored clock reading.
   */
  it('formats the stored reading without applying the fake UTC offset', () => {
    expect(formatClockTime('2026-08-22T09:00:00.000000Z', 'en')).toMatch(/^9:00/);
    expect(formatClockTime('2026-08-22T17:00:00.000000Z', 'en')).toMatch(/^5:00/);
  });

  it('uses the locale numbering system', () => {
    expect(formatClockTime('09:00', 'ar-EG')).toContain('٩');
  });

  it('returns empty for an unparseable value', () => {
    expect(formatClockTime(null, 'en')).toBe('');
  });
});

describe('clockRangeMinutes', () => {
  it('measures a same-day range', () => {
    expect(clockRangeMinutes('09:00', '17:00')).toBe(480);
    expect(clockRangeMinutes('10:00', '14:30')).toBe(270);
  });

  it('treats a wrapped range as crossing midnight rather than negative', () => {
    expect(clockRangeMinutes('22:00', '02:00')).toBe(240);
  });

  it('is zero when either bound is unparseable', () => {
    expect(clockRangeMinutes('', '17:00')).toBe(0);
  });
});

describe('isWithinClockRange', () => {
  it('covers a same-day range, end-exclusive', () => {
    expect(isWithinClockRange('09:00', '17:00', 9 * 60)).toBe(true);
    expect(isWithinClockRange('09:00', '17:00', 17 * 60)).toBe(false);
    expect(isWithinClockRange('09:00', '17:00', 8 * 60 + 59)).toBe(false);
  });

  it('covers both sides of a range that crosses midnight', () => {
    expect(isWithinClockRange('22:00', '02:00', 23 * 60)).toBe(true);
    expect(isWithinClockRange('22:00', '02:00', 60)).toBe(true);
    expect(isWithinClockRange('22:00', '02:00', 12 * 60)).toBe(false);
  });
});

describe('formatDuration', () => {
  it('drops the empty unit', () => {
    expect(formatDuration(480, 'en', 'h', 'm')).toBe('8h');
    expect(formatDuration(45, 'en', 'h', 'm')).toBe('45m');
    expect(formatDuration(450, 'en', 'h', 'm')).toBe('7h 30m');
  });

  it('localizes the digits', () => {
    expect(formatDuration(480, 'ar-EG', ' س', ' د')).toContain('٨');
  });
});
