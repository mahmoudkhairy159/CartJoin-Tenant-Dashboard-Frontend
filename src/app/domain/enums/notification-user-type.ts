// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Notification/App/Enums/NotificationUserType.php  (backed by int)

export const NotificationUserType = {
  CUSTOMER: 1,
  TENANT_ADMIN: 2,
  ADMIN: 3,
  VENDOR_ADMIN: 4,
} as const;

export type NotificationUserType = (typeof NotificationUserType)[keyof typeof NotificationUserType];

export const NotificationUserTypeValues: readonly NotificationUserType[] = Object.values(NotificationUserType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const NotificationUserTypeLabels: Record<NotificationUserType, string> = {
  [NotificationUserType.CUSTOMER]: 'Customer',
  [NotificationUserType.TENANT_ADMIN]: 'Tenant Admin',
  [NotificationUserType.ADMIN]: 'Admin',
  [NotificationUserType.VENDOR_ADMIN]: 'Vendor Admin',
};

export function isNotificationUserType(value: unknown): value is NotificationUserType {
  return (NotificationUserTypeValues as readonly unknown[]).includes(value);
}
