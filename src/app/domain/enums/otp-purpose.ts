// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit df2d64de. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Auth/App/Enums/OtpPurpose.php  (backed by int)

export const OtpPurpose = {
  RegisterVerification: 1,
  PhoneVerification: 2,
  PhoneChange: 3,
  PasswordReset: 4,
  GuestPurchaseClaim: 5,
  GuestOrderTracking: 6,
} as const;

export type OtpPurpose = (typeof OtpPurpose)[keyof typeof OtpPurpose];

export const OtpPurposeValues: readonly OtpPurpose[] = Object.values(OtpPurpose);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const OtpPurposeLabels: Record<OtpPurpose, string> = {
  [OtpPurpose.RegisterVerification]: 'Registerverification',
  [OtpPurpose.PhoneVerification]: 'Phoneverification',
  [OtpPurpose.PhoneChange]: 'Phonechange',
  [OtpPurpose.PasswordReset]: 'Passwordreset',
  [OtpPurpose.GuestPurchaseClaim]: 'Guestpurchaseclaim',
  [OtpPurpose.GuestOrderTracking]: 'Guestordertracking',
};

export function isOtpPurpose(value: unknown): value is OtpPurpose {
  return (OtpPurposeValues as readonly unknown[]).includes(value);
}
