// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/TenantAdmin/App/Enums/Gender.php  (backed by int)

export const TenantAdminGender = {
  MALE: 1,
  FEMALE: 2,
} as const;

export type TenantAdminGender = (typeof TenantAdminGender)[keyof typeof TenantAdminGender];

export const TenantAdminGenderValues: readonly TenantAdminGender[] = Object.values(TenantAdminGender);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const TenantAdminGenderLabels: Record<TenantAdminGender, string> = {
  [TenantAdminGender.MALE]: 'Male',
  [TenantAdminGender.FEMALE]: 'Female',
};

export function isTenantAdminGender(value: unknown): value is TenantAdminGender {
  return (TenantAdminGenderValues as readonly unknown[]).includes(value);
}
