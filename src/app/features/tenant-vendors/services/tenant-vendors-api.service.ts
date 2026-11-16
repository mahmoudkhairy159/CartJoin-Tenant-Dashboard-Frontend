import { EntitySelectSource } from '@shared/components/entity-select/entity-select-options.service';
import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';
import { VendorAddressType } from '@domain/enums/vendor-address-type';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  TenantVendor,
  TenantVendorCommissionPayload,
  TenantVendorStatusPayload,
  VendorAddress,
  VendorPayoutAccount,
} from '@domain/models/tenant-vendor.model';

export interface TenantVendorWriteOptions {
  context?: HttpContext;
}

export interface TenantVendorListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  status?: TenantVendorStatus;
  vendorId?: number;
}

export interface VendorAddressListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  vendorId?: number;
  type?: VendorAddressType;
  countryId?: number;
}

export interface VendorPayoutAccountListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  vendorId?: number;
  provider?: string;
  isVerified?: 0 | 1;
}

/** One page is plenty for a picker; search narrows it server-side. */
const VENDOR_OPTIONS_PAGE_SIZE = 50;

/**
 * The marketplace, from `Modules/Vendor/routes/tenant-api.php`:
 *
 * ```php
 * tenant-vendors           index show + approve suspend reject pending commission
 * vendor-addresses         index show
 * vendor-payout-accounts   index show
 * ```
 *
 * **One service for all three**, because the two read-only resources exist only
 * to describe a vendor the store already has an association with, and both
 * filter by `vendorId`.
 *
 * Composing `ApiClient` rather than extending `CrudApiService`: there is no
 * create, no update, no destroy anywhere here. The store does not own vendor
 * records; it owns the decision to let a vendor trade and on what commission.
 *
 * **Every write answers with a message, not the record.** All five status and
 * commission routes call `messageResponse(...)`, so a caller must refetch to
 * see the new state.
 */
@Injectable({ providedIn: 'root' })
export class TenantVendorsApiService {
  private readonly api = inject(ApiClient);

  private readonly vendorsPath = 'tenant-vendors';
  private readonly addressesPath = 'vendor-addresses';
  private readonly payoutAccountsPath = 'vendor-payout-accounts';

  readonly pickerSource: EntitySelectSource = Object.assign(
    (query: { search?: string; per_page: number }) => this.vendorOptionsSource(query),
    {
      resolve: (id: number) =>
        this.listVendors({ vendorId: id, per_page: 1 }).pipe(
          map((page) => {
            const record = page?.items.find((item) => item.vendor_id === id);
            return record?.vendor?.name ? { id, name: record.vendor.name } : undefined;
          }),
        ),
    },
  );

  // ------------------------------------------------------------------
  // Vendor associations
  // ------------------------------------------------------------------

  listVendors(query: TenantVendorListQuery = {}): Observable<Paginated<TenantVendor> | undefined> {
    return this.api.get<Paginated<TenantVendor>>(this.vendorsPath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        status: query.status,
        vendorId: query.vendorId,
      }),
    });
  }

  showVendor(id: number): Observable<TenantVendor | undefined> {
    return this.api.get<TenantVendor>(`${this.vendorsPath}/${id}`);
  }

  /**
   * The four status moves.
   *
   * Each is a separate route with its own permission key, and the target is
   * implied by the route — the body carries only optional notes. An illegal
   * move (approved → pending, anything out of rejected) comes back as **422**
   * with the reason, not 404, so callers should surface the message rather than
   * treat it as a missing record.
   */
  approveVendor(
    id: number,
    payload: TenantVendorStatusPayload = {},
    options: TenantVendorWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.post<void>(`${this.vendorsPath}/${id}/approve`, payload, options);
  }

  suspendVendor(
    id: number,
    payload: TenantVendorStatusPayload = {},
    options: TenantVendorWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.post<void>(`${this.vendorsPath}/${id}/suspend`, payload, options);
  }

  rejectVendor(
    id: number,
    payload: TenantVendorStatusPayload = {},
    options: TenantVendorWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.post<void>(`${this.vendorsPath}/${id}/reject`, payload, options);
  }

  /** The route is `/pending`; the controller action is `markPending`. */
  markVendorPending(
    id: number,
    payload: TenantVendorStatusPayload = {},
    options: TenantVendorWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.post<void>(`${this.vendorsPath}/${id}/pending`, payload, options);
  }

  /** 0–100 with at most two decimals, as a string so `decimal:0,2` is met. */
  updateVendorCommission(
    id: number,
    payload: TenantVendorCommissionPayload,
    options: TenantVendorWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.post<void>(`${this.vendorsPath}/${id}/commission`, payload, options);
  }

  /**
   * Options for a vendor picker, built from the association list. There is no
   * `list-dropdown` route on any of these three resources.
   *
   * The option id is the **vendor's** id, not the association's, because that
   * is what the `vendorId` filter on addresses and payout accounts expects.
   */
  vendorOptionsSource(
    query: { search?: string; per_page?: number } = {},
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.listVendors({
      search: query.search,
      per_page: query.per_page ?? VENDOR_OPTIONS_PAGE_SIZE,
    }).pipe(
      map((page) =>
        page
          ? {
              ...page,
              items: page.items.map((association) => ({
                id: association.vendor_id,
                name: association.vendor?.name || `#${association.vendor_id}`,
              })),
            }
          : undefined,
      ),
    );
  }

  // ------------------------------------------------------------------
  // Addresses — gated on `tenant-vendors.show`, not a key of their own
  // ------------------------------------------------------------------

  listAddresses(
    query: VendorAddressListQuery = {},
  ): Observable<Paginated<VendorAddress> | undefined> {
    return this.api.get<Paginated<VendorAddress>>(this.addressesPath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        vendorId: query.vendorId,
        type: query.type,
        countryId: query.countryId,
      }),
    });
  }

  showAddress(id: number): Observable<VendorAddress | undefined> {
    return this.api.get<VendorAddress>(`${this.addressesPath}/${id}`);
  }

  // ------------------------------------------------------------------
  // Payout accounts — references arrive masked and cannot be unmasked
  // ------------------------------------------------------------------

  listPayoutAccounts(
    query: VendorPayoutAccountListQuery = {},
  ): Observable<Paginated<VendorPayoutAccount> | undefined> {
    return this.api.get<Paginated<VendorPayoutAccount>>(this.payoutAccountsPath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        vendorId: query.vendorId,
        provider: query.provider,
        isVerified: query.isVerified,
      }),
    });
  }

  showPayoutAccount(id: number): Observable<VendorPayoutAccount | undefined> {
    return this.api.get<VendorPayoutAccount>(`${this.payoutAccountsPath}/${id}`);
  }
}
