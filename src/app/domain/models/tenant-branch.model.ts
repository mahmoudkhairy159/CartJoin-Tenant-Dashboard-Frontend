import { BranchAddressType } from '@domain/enums/branch-address-type';
import { TranslationMap } from '@shared/utils/translations';

export interface BranchWorkingHours {
  day: number;
  opens_at: string;
  closes_at: string;
}

export interface BranchLifecyclePreview {
  status: number;
  status_label: string;
  can_archive: boolean;
  can_delete: boolean;
  allowed_transitions: { status: number; label: string }[];
  dependencies: Record<string, number | boolean>;
}

export interface BranchLifecycleChange {
  status: number;
  reason: string;
  is_default?: true;
  is_pickup_point: boolean;
  working_hours: BranchWorkingHours[];
}

/** One locale's branch text. Keyed by locale in {@link TenantBranchTranslations}. */
export interface TenantBranchTranslationFields {
  name: string | null;
  slug: string | null;
}

/**
 * `{"en": {"name": …, "slug": …}, "ar": {…}}`.
 *
 * A locale-keyed **object**, not a list — this is what Astrotomic's
 * `getTranslationsArray()` emits and what every branch resource returns. Read
 * it with `translationField()`, never `Array.find`.
 */
export type TenantBranchTranslations = TranslationMap<TenantBranchTranslationFields>;

/** One locale's address text. */
export interface BranchAddressTranslationFields {
  address: string | null;
}

export type BranchAddressTranslations = TranslationMap<BranchAddressTranslationFields>;

/** Audit attribution, eager-loaded on both list and detail. */
export interface BranchAuditActor {
  id: number;
  name: string;
  type: string;
}

/**
 * The owning tenant, embedded on every branch row. `indexWith()` eager-loads
 * the `tenant` relation and `BaseTenantBranchResource` emits it in full, so the
 * owning-tenant column (FR-012) costs no extra request.
 */
export interface BranchOwningTenant {
  id: number;
  name: string;
  slug: string;
  email: string | null;
  phone: string | null;
  image_url: string | null;
}

/**
 * A branch's address.
 *
 * `address` is translatable. The top-level field carries the value resolved for
 * the request locale, while `translations` carries every locale for editing.
 * The complete metadata payload is writable, and eager-loaded country, state,
 * and city relations arrive as nested resources for display.
 */
export interface BranchAddressGeo {
  id: number;
  name: string;
}

export interface BranchAddress {
  id: number;
  tenant_id: number;
  branch_id: number;
  /** Current-locale value; may be null before any translation is saved. */
  address: string | null;
  /**
   * `DECIMAL(10,7)` — serialised as a **string** by Laravel's `decimal:7` cast
   * (`"30.0131000"`, trailing zeros and all), exactly like money. Typing these
   * as `number` is what silently broke the map: `google.maps.Map` rejects a
   * string `lat`/`lng` without throwing and simply renders no tiles. Coerce at
   * the point of use.
   */
  latitude: string | null;
  longitude: string | null;
  translations: BranchAddressTranslations;
  type: BranchAddressType | null;
  type_label: string | null;
  phone: string | null;
  city_id: number | null;
  state_id: number | null;
  country_id: number | null;
  city?: BranchAddressGeo | null;
  state?: BranchAddressGeo | null;
  country?: BranchAddressGeo | null;
  postal_code: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * One row of `GET /tenant-branches`.
 *
 * Both `indexSelected()` and `showSelected()` return `['id', 'tenant_id']`, so
 * the `phone`, `email`, `created_at` and `updated_at` keys the resource emits
 * serialize as `null` on every branch — on the detail view as well as the list
 * (B-001). They are omitted from the type entirely so no component can read
 * them by accident. This does **not** mean the columns are unused: they are
 * real, writable columns, which is why the edit form must never blank them.
 *
 * Relations are unaffected by the column select: `tenant`, `address`,
 * `createdBy` and `updatedBy` are eager-loaded and arrive populated. `address`
 * is nonetheless nullable — the 1:1 row is created by the API write path, but
 * a branch imported through another route may not have one.
 */
export interface TenantBranchListItem {
  id: number;
  status?: number;
  status_label?: string;
  is_default?: boolean;
  is_pickup_point?: boolean | 0 | 1;
  working_hours?: BranchWorkingHours[];
  tenant_id: number;
  name: string;
  slug: string;
  address: BranchAddress | null;
  tenant: BranchOwningTenant;
  translations: TenantBranchTranslations;
  created_by: BranchAuditActor | null;
  updated_by: BranchAuditActor | null;
}

/**
 * `GET /tenant-branches/{id}`.
 *
 * Unusually, this is no richer than a list row — `showSelected()` applies the
 * same two-column restriction (B-001), and both resources now emit
 * `translations` unconditionally.
 */
export type TenantBranch = TenantBranchListItem;
