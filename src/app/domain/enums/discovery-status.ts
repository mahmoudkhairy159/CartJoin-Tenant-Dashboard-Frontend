// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9e667185. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Storefront/App/Enums/DiscoveryStatus.php  (backed by int)

export const DiscoveryStatus = {
  PENDING: 1,
  APPROVED: 2,
  REJECTED: 3,
} as const;

export type DiscoveryStatus = (typeof DiscoveryStatus)[keyof typeof DiscoveryStatus];

export const DiscoveryStatusValues: readonly DiscoveryStatus[] = Object.values(DiscoveryStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const DiscoveryStatusLabels: Record<DiscoveryStatus, string> = {
  [DiscoveryStatus.PENDING]: 'Pending',
  [DiscoveryStatus.APPROVED]: 'Approved',
  [DiscoveryStatus.REJECTED]: 'Rejected',
};

export function isDiscoveryStatus(value: unknown): value is DiscoveryStatus {
  return (DiscoveryStatusValues as readonly unknown[]).includes(value);
}
