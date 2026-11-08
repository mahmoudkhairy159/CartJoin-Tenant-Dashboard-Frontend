/**
 * Converts between the local wall-clock value of the date-time field and
 * the API timestamp.
 *
 * The field uses **local wall-clock time** in `yyyy-MM-ddTHH:mm`
 * with no zone; the API speaks **ISO-8601 UTC**. Converting in only one
 * direction, or forgetting to convert at all, shifts every stored time by the
 * operator's offset — which is invisible in a UTC+0 test and wrong everywhere
 * else.
 */

/** Local date-time value (`yyyy-MM-ddTHH:mm`) to ISO-8601 UTC, or null. */
export function toBackendDateTime(local: string): string | null {
  if (!local) {
    return null;
  }
  const date = new Date(local);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** ISO-8601 from the API to a local date-time value, or `''`. */
export function toDateTimeInputValue(iso: string | null): string {
  if (!iso) {
    return '';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
