// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Tenant/App/Enums/TenantDomainStatus.php  (backed by int)

export const TenantDomainStatus = {
  PENDING: 1,
  VERIFIED: 2,
  REVOKED: 3,
} as const;

export type TenantDomainStatus = (typeof TenantDomainStatus)[keyof typeof TenantDomainStatus];

export const TenantDomainStatusValues: readonly TenantDomainStatus[] = Object.values(TenantDomainStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const TenantDomainStatusLabels: Record<TenantDomainStatus, string> = {
  [TenantDomainStatus.PENDING]: 'Pending',
  [TenantDomainStatus.VERIFIED]: 'Verified',
  [TenantDomainStatus.REVOKED]: 'Revoked',
};

export function isTenantDomainStatus(value: unknown): value is TenantDomainStatus {
  return (TenantDomainStatusValues as readonly unknown[]).includes(value);
}
