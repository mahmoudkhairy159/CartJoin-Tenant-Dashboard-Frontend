// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9389c3bb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Core/App/Enums/WeekDay.php  (backed by int)

export const WeekDay = {
  Sunday: 1,
  Monday: 2,
  Tuesday: 3,
  Wednesday: 4,
  Thursday: 5,
  Friday: 6,
  Saturday: 7,
} as const;

export type WeekDay = (typeof WeekDay)[keyof typeof WeekDay];

export const WeekDayValues: readonly WeekDay[] = Object.values(WeekDay);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const WeekDayLabels: Record<WeekDay, string> = {
  [WeekDay.Sunday]: 'Sunday',
  [WeekDay.Monday]: 'Monday',
  [WeekDay.Tuesday]: 'Tuesday',
  [WeekDay.Wednesday]: 'Wednesday',
  [WeekDay.Thursday]: 'Thursday',
  [WeekDay.Friday]: 'Friday',
  [WeekDay.Saturday]: 'Saturday',
};

export function isWeekDay(value: unknown): value is WeekDay {
  return (WeekDayValues as readonly unknown[]).includes(value);
}
