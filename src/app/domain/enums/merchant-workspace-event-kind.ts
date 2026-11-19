// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit e9cac475. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Vendor/App/Enums/MerchantWorkspaceEventKind.php  (backed by int)

export const MerchantWorkspaceEventKind = {
  JOINED: 1,
  APPROVED: 2,
  SUSPENDED: 3,
  REJECTED: 4,
  PENDING: 5,
  BASELINE_PROVEN: 6,
} as const;

export type MerchantWorkspaceEventKind = (typeof MerchantWorkspaceEventKind)[keyof typeof MerchantWorkspaceEventKind];

export const MerchantWorkspaceEventKindValues: readonly MerchantWorkspaceEventKind[] = Object.values(MerchantWorkspaceEventKind);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const MerchantWorkspaceEventKindLabels: Record<MerchantWorkspaceEventKind, string> = {
  [MerchantWorkspaceEventKind.JOINED]: 'Joined',
  [MerchantWorkspaceEventKind.APPROVED]: 'Approved',
  [MerchantWorkspaceEventKind.SUSPENDED]: 'Suspended',
  [MerchantWorkspaceEventKind.REJECTED]: 'Rejected',
  [MerchantWorkspaceEventKind.PENDING]: 'Pending',
  [MerchantWorkspaceEventKind.BASELINE_PROVEN]: 'Baseline Proven',
};

export function isMerchantWorkspaceEventKind(value: unknown): value is MerchantWorkspaceEventKind {
  return (MerchantWorkspaceEventKindValues as readonly unknown[]).includes(value);
}
