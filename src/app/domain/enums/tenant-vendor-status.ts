// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit c07fdab1. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Vendor/App/Enums/TenantVendorStatus.php  (backed by int)

export const TenantVendorStatus = {
  PENDING: 1,
  APPROVED: 2,
  SUSPENDED: 3,
  REJECTED: 4,
} as const;

export type TenantVendorStatus = (typeof TenantVendorStatus)[keyof typeof TenantVendorStatus];

export const TenantVendorStatusValues: readonly TenantVendorStatus[] = Object.values(TenantVendorStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const TenantVendorStatusLabels: Record<TenantVendorStatus, string> = {
  [TenantVendorStatus.PENDING]: 'Pending',
  [TenantVendorStatus.APPROVED]: 'Approved',
  [TenantVendorStatus.SUSPENDED]: 'Suspended',
  [TenantVendorStatus.REJECTED]: 'Rejected',
};

export function isTenantVendorStatus(value: unknown): value is TenantVendorStatus {
  return (TenantVendorStatusValues as readonly unknown[]).includes(value);
}
