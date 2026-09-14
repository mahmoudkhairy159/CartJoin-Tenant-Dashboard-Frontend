// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Tenant/App/Enums/BranchAddressType.php  (backed by int)

export const BranchAddressType = {
  STORE: 1,
  WAREHOUSE: 2,
  OFFICE: 3,
  OTHER: 4,
} as const;

export type BranchAddressType = (typeof BranchAddressType)[keyof typeof BranchAddressType];

export const BranchAddressTypeValues: readonly BranchAddressType[] = Object.values(BranchAddressType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const BranchAddressTypeLabels: Record<BranchAddressType, string> = {
  [BranchAddressType.STORE]: 'Store',
  [BranchAddressType.WAREHOUSE]: 'Warehouse',
  [BranchAddressType.OFFICE]: 'Office',
  [BranchAddressType.OTHER]: 'Other',
};

export function isBranchAddressType(value: unknown): value is BranchAddressType {
  return (BranchAddressTypeValues as readonly unknown[]).includes(value);
}
