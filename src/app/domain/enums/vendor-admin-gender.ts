// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit e55ed88f. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/VendorAdmin/App/Enums/Gender.php  (backed by int)

export const VendorAdminGender = {
  MALE: 1,
  FEMALE: 2,
} as const;

export type VendorAdminGender = (typeof VendorAdminGender)[keyof typeof VendorAdminGender];

export const VendorAdminGenderValues: readonly VendorAdminGender[] = Object.values(VendorAdminGender);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const VendorAdminGenderLabels: Record<VendorAdminGender, string> = {
  [VendorAdminGender.MALE]: 'Male',
  [VendorAdminGender.FEMALE]: 'Female',
};

export function isVendorAdminGender(value: unknown): value is VendorAdminGender {
  return (VendorAdminGenderValues as readonly unknown[]).includes(value);
}
