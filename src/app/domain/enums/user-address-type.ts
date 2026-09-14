// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/User/App/Enums/UserAddressType.php  (backed by int)

export const UserAddressType = {
  HOME: 1,
  WORK: 2,
  OTHER: 3,
} as const;

export type UserAddressType = (typeof UserAddressType)[keyof typeof UserAddressType];

export const UserAddressTypeValues: readonly UserAddressType[] = Object.values(UserAddressType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const UserAddressTypeLabels: Record<UserAddressType, string> = {
  [UserAddressType.HOME]: 'Home',
  [UserAddressType.WORK]: 'Work',
  [UserAddressType.OTHER]: 'Other',
};

export function isUserAddressType(value: unknown): value is UserAddressType {
  return (UserAddressTypeValues as readonly unknown[]).includes(value);
}
