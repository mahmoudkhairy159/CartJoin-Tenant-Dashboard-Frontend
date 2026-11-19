// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9389c3bb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/User/App/Enums/CustomerRegistrationOrigin.php  (backed by int)

export const CustomerRegistrationOrigin = {
  STORE: 1,
  PLATFORM: 2,
  UNKNOWN: 3,
} as const;

export type CustomerRegistrationOrigin = (typeof CustomerRegistrationOrigin)[keyof typeof CustomerRegistrationOrigin];

export const CustomerRegistrationOriginValues: readonly CustomerRegistrationOrigin[] = Object.values(CustomerRegistrationOrigin);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CustomerRegistrationOriginLabels: Record<CustomerRegistrationOrigin, string> = {
  [CustomerRegistrationOrigin.STORE]: 'Store',
  [CustomerRegistrationOrigin.PLATFORM]: 'Platform',
  [CustomerRegistrationOrigin.UNKNOWN]: 'Unknown',
};

export function isCustomerRegistrationOrigin(value: unknown): value is CustomerRegistrationOrigin {
  return (CustomerRegistrationOriginValues as readonly unknown[]).includes(value);
}
