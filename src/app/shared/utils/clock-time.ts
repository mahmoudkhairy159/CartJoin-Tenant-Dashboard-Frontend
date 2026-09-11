/**
 * Wall-clock helpers for the platform's `date_format:H:i` time fields.
 *
 * The stored value is a clock reading with no date and no zone — "the shop
 * opens at 09:00", not "the shop opens at 09:00 UTC". `WorkingHourSlot` casts
 * `start_time`/`end_time` to `datetime:H:i:s`, so Eloquent hands the resource a
 * Carbon instance and `json_encode` serialises it as a full ISO timestamp
 * (`2026-08-22T09:00:00.000000Z`) rather than `09:00`.
 *
 * That means the clock component has to be read out of the string. Passing it
 * through `new Date(...)` would apply the fake `Z` offset and shift 09:00 to
 * 12:00 in Africa/Cairo, so every helper below works on the digits directly and
 * only ever constructs a Date from an already-local hour/minute pair.
 */

/** Minutes in a day — the modulus every clock-arithmetic helper works in. */
const MINUTES_PER_DAY = 24 * 60;

/**
 * `HH:mm`, or `''` when the value is absent or unparseable.
 *
 * Accepts `H:i`, `H:i:s`, and the ISO form above. The `T`-or-start anchor is
 * what keeps `2026-08-22T09:00` from matching on the `08-22` fragment.
 */
export function normalizeClockTime(value: string | null | undefined): string {
  const match = /(?:^|T)(\d{1,2}):([0-5]\d)/.exec((value ?? '').trim());
  if (!match) {
    return '';
  }
  const hours = Number(match[1]);
  return hours >= 0 && hours <= 23 ? `${String(hours).padStart(2, '0')}:${match[2]}` : '';
}

/** Minutes since midnight, or `null` when the value is unparseable. */
export function clockMinutes(value: string | null | undefined): number | null {
  const normalized = normalizeClockTime(value);
  if (!normalized) {
    return null;
  }
  return Number(normalized.slice(0, 2)) * 60 + Number(normalized.slice(3, 5));
}

/**
 * Locale-formatted clock reading — `9:00 AM` in `en`, `٩:٠٠ ص` in `ar`.
 *
 * The Date is built from local components, so no zone conversion happens; it
 * exists only to give `Intl` something to format.
 */
export function formatClockTime(value: string | null | undefined, locale: string): string {
  const minutes = clockMinutes(value);
  if (minutes === null) {
    return '';
  }
  const stamp = new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60);
  return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(stamp);
}

/**
 * Length of a `from`-`to` range in minutes.
 *
 * A `to` at or before `from` is read as crossing midnight (22:00-02:00 = four
 * hours) rather than as a negative span. The platform never validates
 * `from < to` (FR-037 leaves that to the client), so both orders do arrive.
 */
export function clockRangeMinutes(from: string, to: string): number {
  const start = clockMinutes(from);
  const end = clockMinutes(to);
  if (start === null || end === null) {
    return 0;
  }
  return end > start ? end - start : MINUTES_PER_DAY - start + end;
}

/** True when `now` (minutes since midnight) falls inside the range. */
export function isWithinClockRange(from: string, to: string, nowMinutes: number): boolean {
  const start = clockMinutes(from);
  const end = clockMinutes(to);
  if (start === null || end === null) {
    return false;
  }
  return end > start
    ? nowMinutes >= start && nowMinutes < end
    : nowMinutes >= start || nowMinutes < end;
}

/** `7h 30m` / `8h` / `45m`, localized digits, for a duration chip. */
export function formatDuration(
  minutes: number,
  locale: string,
  unitHour: string,
  unitMinute: string,
): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const number = (value: number) => new Intl.NumberFormat(locale).format(value);

  if (hours === 0) {
    return `${number(rest)}${unitMinute}`;
  }
  if (rest === 0) {
    return `${number(hours)}${unitHour}`;
  }
  return `${number(hours)}${unitHour} ${number(rest)}${unitMinute}`;
}
