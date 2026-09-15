import type { StatusChipVariant } from '../components/status-chip/status-chip.component';

/**
 * Canonical semantic buckets for status-chip coloring. Every feature's
 * `*StatusVariant()` function should declare its enum cases through this
 * helper instead of returning raw StatusChipVariant string literals, so the
 * same real-world state (rejected, pending, closed, ...) can't drift to a
 * different tone in a different module.
 */
export type StatusToneGroup = 'positive' | 'pending' | 'negative' | 'inactive' | 'neutral';

const TONE_BY_GROUP: Record<StatusToneGroup, StatusChipVariant> = {
  positive: 'success',
  pending: 'warning',
  negative: 'danger',
  inactive: 'muted',
  neutral: 'neutral',
};

export function statusTone<T extends string | number>(
  value: T | null | undefined,
  groups: Partial<Record<StatusToneGroup, readonly T[]>>,
  fallback: StatusToneGroup = 'neutral',
): StatusChipVariant {
  if (value != null) {
    for (const group of Object.keys(groups) as StatusToneGroup[]) {
      if (groups[group]?.includes(value)) {
        return TONE_BY_GROUP[group];
      }
    }
  }
  return TONE_BY_GROUP[fallback];
}
