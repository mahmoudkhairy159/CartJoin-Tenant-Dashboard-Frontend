import { I18nService } from '@core/i18n/i18n.service';
import { TenantVendorStatus, TenantVendorStatusValues } from '@domain/enums/tenant-vendor-status';
import { VendorAddressType, VendorAddressTypeValues } from '@domain/enums/vendor-address-type';
import {
  TenantVendor,
  VendorAddress,
  VendorPayoutAccount,
} from '@domain/models/tenant-vendor.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

// ---------------------------------------------------------------------------
// Vendors
// ---------------------------------------------------------------------------

export function tenantVendorColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<TenantVendor>[] {
  const dash = i18n.instant('tenantVendors.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      // `row.id` is the `tenant_vendors` association id — exactly what
      // `/tenant-vendors/:id` takes — not `row.vendor_id`, which addresses the
      // platform-side vendor and has no page on this surface. The link sits on
      // the name rather than the bare id column: it is the headline cell, and a
      // self-reference here still drives whole-row navigation.
      key: 'vendor',
      header: i18n.instant('tenantVendors.columns.vendor'),
      cell: (row) => row.vendor?.name || `${i18n.instant('relationships.vendor')} #${row.vendor_id}`,
      reference: (row) => ({ type: 'tenant-vendor' as const, id: row.id }),
    },
    {
      key: 'contact',
      header: i18n.instant('tenantVendors.columns.contact'),
      cell: (row) => row.vendor?.email ?? row.vendor?.phone ?? dash,
    },
    { key: 'status', header: i18n.instant('tenantVendors.columns.status') },
    {
      key: 'commission_percentage',
      header: i18n.instant('tenantVendors.columns.commission'),
      align: 'end',
    },
    {
      key: 'first_approved_at',
      header: i18n.instant('tenantVendors.columns.tradingSince'),
      cell: (row) => formatBackendUtcDateTime(row.first_approved_at, locale, 'mediumDate', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function tenantVendorFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('tenantVendors.filters.status'),
      options: TenantVendorStatusValues.map((value) => ({
        label: i18n.instant(`tenantVendors.statuses.${value}`),
        value,
      })),
    },
  ];
}

/**
 * Approved is the only healthy state. Pending is waiting on the store, so it
 * reads as a prompt rather than a problem. Suspended and rejected are both
 * negative outcomes — kept in the same tone as REJECTED everywhere else in the
 * app (returns, reviews, support tickets, wallet/loyalty adjustments).
 */
export function tenantVendorStatusVariant(status: TenantVendorStatus): StatusChipVariant {
  return statusTone(status, {
    positive: [TenantVendorStatus.APPROVED],
    pending: [TenantVendorStatus.PENDING],
    negative: [TenantVendorStatus.SUSPENDED, TenantVendorStatus.REJECTED],
  });
}

export function tenantVendorStatusLabels(i18n: I18nService): Record<string | number, string> {
  return Object.fromEntries(
    TenantVendorStatusValues.map((value) => [
      value,
      i18n.instant(`tenantVendors.statuses.${value}`),
    ]),
  );
}

/**
 * The commission as the operator wrote it, with a percent sign.
 *
 * Left as a string: a percentage with two decimals does not need arithmetic
 * here, and formatting it as a number would invent precision the API did not
 * send.
 */
export function commissionLabel(vendor: TenantVendor, dash: string): string {
  const value = vendor.commission_percentage;
  return value === null || value === undefined || value === '' ? dash : `${value}%`;
}

// ---------------------------------------------------------------------------
// Addresses
// ---------------------------------------------------------------------------

export function vendorAddressColumns(i18n: I18nService): readonly DataTableColumn<VendorAddress>[] {
  const dash = i18n.instant('tenantVendors.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      reference: (row) => ({ type: 'tenant-vendor', id: row.vendor?.tenant_vendor_id }),
      key: 'vendor',
      header: i18n.instant('vendorAddresses.columns.vendor'),
      cell: (row) => row.vendor?.name || `${i18n.instant('relationships.vendor')} #${row.vendor_id}`,
    },
    { key: 'type', header: i18n.instant('vendorAddresses.columns.type') },
    { key: 'address', header: i18n.instant('vendorAddresses.columns.address') },
    {
      key: 'postal_code',
      header: i18n.instant('vendorAddresses.columns.postalCode'),
      cell: (row) => row.postal_code ?? dash,
    },
    {
      key: 'phone',
      header: i18n.instant('vendorAddresses.columns.phone'),
      cell: (row) => row.phone ?? dash,
    },
  ];
}

export function vendorAddressFilters(
  i18n: I18nService,
  vendorSource: EntitySelectSource,
): readonly FilterDefinition[] {
  return [
    {
      kind: 'entity',
      key: 'vendorId',
      label: i18n.instant('vendorAddresses.filters.vendor'),
      source: vendorSource,
    },
    {
      key: 'type',
      label: i18n.instant('vendorAddresses.filters.type'),
      options: VendorAddressTypeValues.map((value) => ({
        label: i18n.instant(`vendorAddresses.types.${value}`),
        value,
      })),
    },
    // `countryId` is whitelisted but not offered: the geo lookups would have to
    // resolve three ids per row to make the result legible, for a filter nobody
    // reaches for on a list this small.
  ];
}

/** The two lines joined, which is all the resource carries in readable form. */
export function addressLabel(address: VendorAddress, dash: string): string {
  const lines = [address.line1, address.line2].filter(Boolean);
  return lines.length > 0 ? lines.join(', ') : dash;
}

export function vendorAddressTypeLabels(i18n: I18nService): Record<string | number, string> {
  return Object.fromEntries(
    VendorAddressTypeValues.map((value) => [value, i18n.instant(`vendorAddresses.types.${value}`)]),
  );
}

// ---------------------------------------------------------------------------
// Payout accounts
// ---------------------------------------------------------------------------

export function vendorPayoutAccountColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<VendorPayoutAccount>[] {
  const dash = i18n.instant('tenantVendors.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      reference: (row) => ({ type: 'tenant-vendor', id: row.vendor?.tenant_vendor_id }),
      key: 'vendor',
      header: i18n.instant('vendorPayoutAccounts.columns.vendor'),
      cell: (row) => row.vendor?.name || `${i18n.instant('relationships.vendor')} #${row.vendor_id}`,
    },
    {
      key: 'provider',
      header: i18n.instant('vendorPayoutAccounts.columns.provider'),
      cell: (row) => row.provider ?? dash,
    },
    { key: 'reference', header: i18n.instant('vendorPayoutAccounts.columns.reference') },
    { key: 'is_verified', header: i18n.instant('vendorPayoutAccounts.columns.verified') },
    {
      key: 'created_at',
      header: i18n.instant('vendorPayoutAccounts.columns.addedAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'mediumDate', dash),
    },
  ];
}

export function vendorPayoutAccountFilters(
  i18n: I18nService,
  vendorSource: EntitySelectSource,
): readonly FilterDefinition[] {
  return [
    {
      kind: 'entity',
      key: 'vendorId',
      label: i18n.instant('vendorPayoutAccounts.filters.vendor'),
      source: vendorSource,
    },
    {
      key: 'isVerified',
      label: i18n.instant('vendorPayoutAccounts.filters.verified'),
      options: [
        { label: i18n.instant('vendorPayoutAccounts.verified.yes'), value: 1 },
        { label: i18n.instant('vendorPayoutAccounts.verified.no'), value: 0 },
      ],
    },
    {
      kind: 'text',
      key: 'provider',
      label: i18n.instant('vendorPayoutAccounts.filters.provider'),
      dir: 'ltr',
    },
  ];
}

export function verifiedLabels(i18n: I18nService): Record<string, string> {
  return {
    true: i18n.instant('vendorPayoutAccounts.verified.yes'),
    false: i18n.instant('vendorPayoutAccounts.verified.no'),
  };
}
