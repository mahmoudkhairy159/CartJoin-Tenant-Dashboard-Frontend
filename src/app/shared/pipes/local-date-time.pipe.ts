import { formatDate } from '@angular/common';
import { LOCALE_ID, Pipe, PipeTransform, inject } from '@angular/core';

/**
 * Formats backend UTC instants in the browser's local timezone.
 *
 * Laravel mostly returns ISO strings with an explicit UTC offset (`Z` or
 * `+00:00`). A few resources historically returned SQL-like datetime strings
 * without an offset; those are still UTC from the backend, so this pipe appends
 * `Z` before formatting. Calendar-only values (`YYYY-MM-DD`) are intentionally
 * left un-normalized: they are dates, not moments in time.
 */
@Pipe({
  name: 'localDateTime',
  standalone: true,
  pure: true,
})
export class LocalDateTimePipe implements PipeTransform {
  private readonly locale = inject(LOCALE_ID);

  transform(
    value: string | number | Date | null | undefined,
    format = 'medium',
    empty = '—',
  ): string {
    if (value === null || value === undefined || value === '') {
      return empty;
    }

    return formatBackendUtcDateTime(value, this.locale, format, empty);
  }
}

export function formatBackendUtcDateTime(
  value: string | number | Date | null | undefined,
  locale: string,
  format = 'medium',
  empty = '—',
): string {
  if (value === null || value === undefined || value === '') {
    return empty;
  }

  try {
    return formatDate(normalizeBackendUtc(value), format, locale);
  } catch {
    return empty;
  }
}

export function normalizeBackendUtc(value: string | number | Date): string | number | Date {
  if (value instanceof Date || typeof value === 'number') {
    return value;
  }

  const trimmed = value.trim();
  if (!trimmed || /^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }

  if (hasTimezone(trimmed)) {
    return trimmed;
  }

  return `${trimmed.replace(' ', 'T')}Z`;
}

function hasTimezone(value: string): boolean {
  return /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value);
}
