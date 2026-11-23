// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/GiftCard/App/Enums/GiftCardWorkStatus.php  (backed by int)

export const GiftCardWorkStatus = {
  QUEUED: 1,
  RUNNING: 2,
  SUCCEEDED: 3,
  FAILED: 4,
} as const;

export type GiftCardWorkStatus = (typeof GiftCardWorkStatus)[keyof typeof GiftCardWorkStatus];

export const GiftCardWorkStatusValues: readonly GiftCardWorkStatus[] = Object.values(GiftCardWorkStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const GiftCardWorkStatusLabels: Record<GiftCardWorkStatus, string> = {
  [GiftCardWorkStatus.QUEUED]: 'Queued',
  [GiftCardWorkStatus.RUNNING]: 'Running',
  [GiftCardWorkStatus.SUCCEEDED]: 'Succeeded',
  [GiftCardWorkStatus.FAILED]: 'Failed',
};

export function isGiftCardWorkStatus(value: unknown): value is GiftCardWorkStatus {
  return (GiftCardWorkStatusValues as readonly unknown[]).includes(value);
}
