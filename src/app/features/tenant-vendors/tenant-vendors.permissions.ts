import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Vendor/config/tenant_acl.php` — seven keys, and the shape is unusual
 * in three ways worth stating rather than rediscovering:
 *
 * - **Every status move has its own key.** `approve`, `suspend`, `reject` and
 *   `pending` are four separate grants, so a role can be allowed to suspend a
 *   misbehaving vendor without being allowed to approve a new one.
 * - **The commission key is `commission-update`, not `commission.update`.**
 *   Permission keys are opaque and this one does not follow the dotted
 *   `resource.action` shape at all.
 * - **Vendor addresses have no key of their own.** `VendorAddressController`
 *   gates on `tenant-vendors.show`, so seeing a vendor means seeing where it
 *   ships from. Payout accounts do have their own key.
 */
export const TENANT_VENDOR_PERMISSIONS = {
  show: 'tenant-vendors.show',
  approve: 'tenant-vendors.approve',
  suspend: 'tenant-vendors.suspend',
  reject: 'tenant-vendors.reject',
  pending: 'tenant-vendors.pending',
  updateCommission: 'tenant-vendors.commission-update',
} as const satisfies Record<string, PermissionKey>;

/**
 * Addresses ride on the vendor's own read key; payout accounts do not.
 * Separated so a screen reads the key it is actually gated by.
 */
export const VENDOR_ADDRESS_PERMISSIONS = {
  show: 'tenant-vendors.show',
} as const satisfies Record<string, PermissionKey>;

export const VENDOR_PAYOUT_ACCOUNT_PERMISSIONS = {
  show: 'vendor-payout-accounts.show',
} as const satisfies Record<string, PermissionKey>;
