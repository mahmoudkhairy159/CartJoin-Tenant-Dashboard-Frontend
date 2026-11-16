import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';

export type DateRangeValue = string | number | Date | null | undefined;

/** Calendar dates stay local; timestamp endpoints use the browser's timezone. */
export function formatDateRange(
  start: DateRangeValue,
  end: DateRangeValue,
  locale: string,
  empty = '—',
): string {
  const from = formatBackendUtcDateTime(start, locale, 'd MMM y', '');
  const to = formatBackendUtcDateTime(end, locale, 'd MMM y', '');
  if (!from && !to) return empty;
  if (from && from === to) return from;

  const sameYear =
    from &&
    to &&
    formatBackendUtcDateTime(start, locale, 'y') === formatBackendUtcDateTime(end, locale, 'y');
  return `${sameYear ? formatBackendUtcDateTime(start, locale, 'd MMM') : from || empty} – ${to || empty}`;
}

export function dateRangeTitle(
  start: DateRangeValue,
  end: DateRangeValue,
  locale: string,
  empty = '—',
): string {
  return `${formatBackendUtcDateTime(start, locale, 'medium', empty)} – ${formatBackendUtcDateTime(end, locale, 'medium', empty)}`;
}
