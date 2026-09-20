import { TenantVendorStatus, TenantVendorStatusValues } from '@domain/enums/tenant-vendor-status';
import { VendorAddressType, VendorAddressTypeValues } from '@domain/enums/vendor-address-type';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  stringQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * Each of the three controllers hand-writes its `$request->only()` whitelist
 * and then scopes the query to the acting store, so none of them takes a
 * tenant filter and all of them take `vendorId`.
 *
 * **Nothing here is sortable.** All three call their service's
 * `listByTenantId()` directly and never read `sortBy`/`sortDirection`.
 */

export interface TenantVendorFilters {
  status: TenantVendorStatus;
  vendorId: number;
}

export const TENANT_VENDOR_FILTER_SPEC: FilterSpec<TenantVendorFilters> = {
  status: intEnumQueryValue(TenantVendorStatusValues),
  vendorId: positiveIntegerQueryValue,
};

export type TenantVendorPageQuery = ListQuery<TenantVendorFilters>;

export interface VendorAddressFilters {
  vendorId: number;
  type: VendorAddressType;
  /** Reachable, but no country picker is rendered — see the list view. */
  countryId: number;
}

export const VENDOR_ADDRESS_FILTER_SPEC: FilterSpec<VendorAddressFilters> = {
  vendorId: positiveIntegerQueryValue,
  type: intEnumQueryValue(VendorAddressTypeValues),
  countryId: positiveIntegerQueryValue,
};

export type VendorAddressPageQuery = ListQuery<VendorAddressFilters>;

export interface VendorPayoutAccountFilters {
  vendorId: number;
  /** A free-text provider name; the backend stores no enum for it. */
  provider: string;
  isVerified: 0 | 1;
}

export const VENDOR_PAYOUT_ACCOUNT_FILTER_SPEC: FilterSpec<VendorPayoutAccountFilters> = {
  vendorId: positiveIntegerQueryValue,
  provider: stringQueryValue,
  isVerified: zeroOrOneQueryValue,
};

export type VendorPayoutAccountPageQuery = ListQuery<VendorPayoutAccountFilters>;

/** The page sizes every list in this module offers. */
export const TENANT_VENDOR_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
