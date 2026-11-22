// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Vendor/App/Enums/TenantVendorActorType.php  (backed by int)

export const TenantVendorActorType = {
  PLATFORM_ADMIN: 1,
  TENANT_ADMIN: 2,
  SYSTEM: 3,
} as const;

export type TenantVendorActorType = (typeof TenantVendorActorType)[keyof typeof TenantVendorActorType];

export const TenantVendorActorTypeValues: readonly TenantVendorActorType[] = Object.values(TenantVendorActorType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const TenantVendorActorTypeLabels: Record<TenantVendorActorType, string> = {
  [TenantVendorActorType.PLATFORM_ADMIN]: 'Platform Admin',
  [TenantVendorActorType.TENANT_ADMIN]: 'Tenant Admin',
  [TenantVendorActorType.SYSTEM]: 'System',
};

export function isTenantVendorActorType(value: unknown): value is TenantVendorActorType {
  return (TenantVendorActorTypeValues as readonly unknown[]).includes(value);
}
