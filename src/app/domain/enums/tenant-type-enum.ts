// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit f8946a00. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Tenant/App/Enums/TenantTypeEnum.php  (backed by int)

export const TenantTypeEnum = {
  RETAILER: 1,
  WHOLESALER: 2,
  MANUFACTURER: 3,
  DROPSHIPPER: 4,
  SERVICE_PROVIDER: 5,
  FRANCHISE: 6,
} as const;

export type TenantTypeEnum = (typeof TenantTypeEnum)[keyof typeof TenantTypeEnum];

export const TenantTypeEnumValues: readonly TenantTypeEnum[] = Object.values(TenantTypeEnum);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const TenantTypeEnumLabels: Record<TenantTypeEnum, string> = {
  [TenantTypeEnum.RETAILER]: 'Retailer',
  [TenantTypeEnum.WHOLESALER]: 'Wholesaler',
  [TenantTypeEnum.MANUFACTURER]: 'Manufacturer',
  [TenantTypeEnum.DROPSHIPPER]: 'Dropshipper',
  [TenantTypeEnum.SERVICE_PROVIDER]: 'Service Provider',
  [TenantTypeEnum.FRANCHISE]: 'Franchise',
};

export function isTenantTypeEnum(value: unknown): value is TenantTypeEnum {
  return (TenantTypeEnumValues as readonly unknown[]).includes(value);
}
