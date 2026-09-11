import { WeekDay } from '@domain/enums/week-day';

/**
 * One from/to range within a day. `date_format:H:i` — 24-hour, no seconds.
 *
 * The platform validates the *format* of each value but never checks that
 * `from` precedes `to`, so that rule is enforced client-side (FR-037).
 */
export interface WorkingSlot {
  from: string;
  to: string;
}

export interface WorkingHourSlot extends WorkingSlot {
  id: number;
}

/**
 * One stored day returned by `GET /tenants/{id}`. The read shape carries
 * persistence/display fields (`id`, `day_name`, and slot ids); the replace-all
 * write shape below deliberately omits them.
 */
export interface WorkingHour {
  id: number;
  day: WeekDay;
  day_name: string;
  is_open: 0 | 1;
  slots: WorkingHourSlot[];
}

/**
 * One day of the trading week. All seven are always submitted together
 * (FR-038) — the platform replaces the whole week rather than merging.
 *
 * `slots` is required when `is_open` is 1. The platform's own conditional check
 * compares the open flag against a boolean while validating it as a 0/1
 * integer, so the two never match and the rule never fires (B-002) — the
 * client is the only thing enforcing it (FR-035).
 */
export interface WorkingDay {
  day: WeekDay;
  is_open: 0 | 1;
  slots: WorkingSlot[];
}

export interface UpdateWorkingHoursPayload {
  working_days: WorkingDay[];
}
