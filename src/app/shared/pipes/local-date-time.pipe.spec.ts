import { TestBed } from '@angular/core/testing';

import { LocalDateTimePipe, normalizeBackendUtc } from './local-date-time.pipe';

describe('LocalDateTimePipe', () => {
  it('treats backend datetime strings without an offset as UTC instants', () => {
    expect(normalizeBackendUtc('2026-08-22 10:30:00')).toBe('2026-08-22T10:30:00Z');
    expect(normalizeBackendUtc('2026-08-22T10:30:00')).toBe('2026-08-22T10:30:00Z');
  });

  it('keeps explicit timezone offsets and calendar-only dates unchanged', () => {
    expect(normalizeBackendUtc('2026-08-22T10:30:00+00:00')).toBe(
      '2026-08-22T10:30:00+00:00',
    );
    expect(normalizeBackendUtc('2026-08-22')).toBe('2026-08-22');
  });

  it('delegates formatting to Angular DatePipe using the browser timezone', () => {
    TestBed.configureTestingModule({});

    const pipe = TestBed.runInInjectionContext(() => new LocalDateTimePipe());

    expect(pipe.transform('2026-08-22T10:30:00Z', 'yyyy-MM-dd HH:mm')).toMatch(
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/,
    );
  });
});
