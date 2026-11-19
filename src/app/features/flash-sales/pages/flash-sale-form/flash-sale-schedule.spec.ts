import { scheduleInputValue, scheduleInstant } from './flash-sale-schedule';

describe('Flash sale schedule timezone', () => {
  it('round-trips a tenant clock independently of the browser zone', () => {
    expect(scheduleInstant('2026-11-19T20:00', 'Africa/Cairo')).toBe('2026-11-19T18:00:00.000Z');
    expect(scheduleInputValue('2026-11-19T18:00:00Z', 'Africa/Cairo')).toBe('2026-11-19T20:00');
  });

  it('requires an exact instant for a skipped or repeated tenant wall time', () => {
    const zone = 'America/New_York';
    expect(scheduleInstant('2026-03-08T02:30', zone)).toBeNull();
    expect(scheduleInstant('2026-11-01T01:30', zone)).toBeNull();
    expect(scheduleInstant('2026-11-01T01:30', zone, '2026-11-01T06:30:00Z')).toBe('2026-11-01T06:30:00Z');
    expect(scheduleInstant('2026-11-01T06:30', 'UTC')).toBe('2026-11-01T06:30:00.000Z');
  });
});
