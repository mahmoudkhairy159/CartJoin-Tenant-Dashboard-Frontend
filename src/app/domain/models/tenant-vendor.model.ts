import { TenantVendorActorType } from '@domain/enums/tenant-vendor-actor-type';
import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';
import { VendorAddressType } from '@domain/enums/vendor-address-type';

/**
 * The marketplace side of a store: vendors that sell through it, their
 * addresses and their payout accounts.
 *
 * All three resources are **read-only apart from the vendor's status and
 * commission**. A vendor account belongs to the vendor, not to the store; the
 * store decides whether that vendor may trade and on what commission, and
 * nothing else.
 */

/** The vendor itself, as embedded on the association. Never fetched alone. */
export interface TenantVendorSummary {
  id: number;
  name: string | null;
  slug: string | null;
  logo_url: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
}

/**
 * `TenantVendorResource` — the association between the acting store and one
 * vendor, which is the thing the store actually owns.
 *
 * `status` is a **bare integer**, not the `{ value, label }` object the
 * inventory resources send and not the flat pair product prices send. Three
 * shapes, three models saying which is which.
 *
 * `commission_percentage` is a percentage, not money. It is the one numeric
 * field on this surface that is safe to treat as a number — the request
 * validates `numeric|min:0|max:100|decimal:0,2` and casts with `(float)`.
 */
export interface TenantVendor {
  id: number;
  tenant_id: number;
  vendor_id: number;
  status: TenantVendorStatus;
  commission_percentage: string | number | null;
  /** Who last moved the status, as a polymorphic actor. */
  approved_by_id: number | null;
  approved_by_type: TenantVendorActorType | string | null;
  approved_at: string | null;
  /** The first approval ever, kept even after a suspension cycle. */
  first_approved_by_id: number | null;
  first_approved_by_type: TenantVendorActorType | string | null;
  first_approved_at: string | null;
  /** Set by the last status transition that carried one. */
  notes: string | null;
  created_at: string | null;
  updated_at: string | null;
  /** Eager-loaded on index and show. */
  vendor?: TenantVendorSummary;
}

/**
 * The legal moves of `TenantVendorStatus::canTransitionTo()`, which the backend
 * treats as the single source of truth and enforces with a **422**, not a 404.
 *
 * Mirrored here so the dashboard offers only the moves that can succeed. If the
 * two ever disagree the server wins: an action this map allows but the backend
 * rejects still surfaces the server's message.
 */
export const TENANT_VENDOR_TRANSITIONS: Readonly<
  Record<TenantVendorStatus, readonly TenantVendorStatus[]>
> = {
  [TenantVendorStatus.PENDING]: [TenantVendorStatus.APPROVED, TenantVendorStatus.REJECTED],
  [TenantVendorStatus.APPROVED]: [TenantVendorStatus.SUSPENDED],
  [TenantVendorStatus.SUSPENDED]: [TenantVendorStatus.APPROVED, TenantVendorStatus.PENDING],
  // Terminal. Nothing reaches back out of rejected.
  [TenantVendorStatus.REJECTED]: [],
};

export function canTransitionTo(from: TenantVendorStatus, to: TenantVendorStatus): boolean {
  return (TENANT_VENDOR_TRANSITIONS[from] ?? []).includes(to);
}

/**
 * Every status route takes the same optional body. The target status is implied
 * by which route was called and is never accepted from the payload.
 */
export interface TenantVendorStatusPayload {
  notes?: string | null;
}

/** `decimal:0,2`, 0–100. Sent as a string so the rule is met exactly. */
export interface TenantVendorCommissionPayload {
  commission_percentage: string;
}

/**
 * `VendorAddressResource`. Read-only here: the store can see where a vendor
 * ships from, and nothing more.
 *
 * ⚠️ The tenant controller returns the **`Admin`** resource class for this one
 * resource — `Modules\Vendor\App\resources\Admin\VendorAddress`. The shape is
 * the same either way, but it is why `tenant_id` appears on a tenant-guard
 * payload at all.
 *
 * Country, state and city are bare ids. Geo lookups exist and are auth-only, so
 * they could be resolved, but the list would then issue three lookups per row
 * for a screen nobody sorts or filters by place.
 */
export interface VendorAddress {
  id: number;
  vendor_id: number;
  tenant_id: number;
  type: VendorAddressType;
  country_id: number | null;
  state_id: number | null;
  city_id: number | null;
  line1: string | null;
  line2: string | null;
  postal_code: string | null;
  phone: string | null;
  created_at: string | null;
  updated_at: string | null;
  vendor?: { id: number; name: string | null; slug: string | null; tenant_vendor_id?: number | null };
}

/**
 * `VendorPayoutAccountResource`. Read-only, and deliberately incomplete.
 *
 * ⚠️ **The account reference arrives masked and there is no way to unmask it.**
 * `MasksSensitiveReference::mask()` runs inside the resource, so the full value
 * never leaves the server on this guard. Never present the masked string as if
 * it were the real reference, and never build a payout flow on it.
 */
export interface VendorPayoutAccount {
  id: number;
  vendor_id: number;
  tenant_id: number;
  provider: string | null;
  /** Already masked server-side. The only form of it this guard can see. */
  external_account_reference_masked: string | null;
  is_verified: boolean | 0 | 1;
  created_at: string | null;
  updated_at: string | null;
  vendor?: { id: number; name: string | null; slug: string | null; tenant_vendor_id?: number | null };
}
