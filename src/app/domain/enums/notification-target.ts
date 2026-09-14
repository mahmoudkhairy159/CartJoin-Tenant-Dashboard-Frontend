// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Notification/App/Enums/NotificationTarget.php  (backed by int)

export const NotificationTarget = {
  ALL_CUSTOMERS: 1,
  ALL_TENANT_ADMINS: 2,
  SPECIFIC_CUSTOMERS: 3,
  SPECIFIC_TENANT_ADMINS: 4,
  ALL_ADMINS: 5,
  SPECIFIC_ADMINS: 6,
  ALL_VENDOR_ADMINS: 7,
  SPECIFIC_VENDOR_ADMINS: 8,
} as const;

export type NotificationTarget = (typeof NotificationTarget)[keyof typeof NotificationTarget];

export const NotificationTargetValues: readonly NotificationTarget[] = Object.values(NotificationTarget);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const NotificationTargetLabels: Record<NotificationTarget, string> = {
  [NotificationTarget.ALL_CUSTOMERS]: 'All Customers',
  [NotificationTarget.ALL_TENANT_ADMINS]: 'All Tenant Admins',
  [NotificationTarget.SPECIFIC_CUSTOMERS]: 'Specific Customers',
  [NotificationTarget.SPECIFIC_TENANT_ADMINS]: 'Specific Tenant Admins',
  [NotificationTarget.ALL_ADMINS]: 'All Admins',
  [NotificationTarget.SPECIFIC_ADMINS]: 'Specific Admins',
  [NotificationTarget.ALL_VENDOR_ADMINS]: 'All Vendor Admins',
  [NotificationTarget.SPECIFIC_VENDOR_ADMINS]: 'Specific Vendor Admins',
};

export function isNotificationTarget(value: unknown): value is NotificationTarget {
  return (NotificationTargetValues as readonly unknown[]).includes(value);
}
