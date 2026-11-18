import { I18nService } from '@core/i18n/i18n.service';
import { ProviderRateQuote, TenantShippingProvider } from '@domain/models/shipping-provider.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';

// ---------------------------------------------------------------------------
// Provider bindings
// ---------------------------------------------------------------------------

export function providerColumns(
  i18n: I18nService,
): readonly DataTableColumn<TenantShippingProvider>[] {
  const dash = i18n.instant('shippingProviders.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      key: 'provider',
      header: i18n.instant('shippingProviders.columns.provider'),
      cell: (row) => row.provider?.name || `#${row.provider_id}`,
    },
    {
      key: 'code',
      header: i18n.instant('shippingProviders.columns.code'),
      cell: (row) => row.provider?.code ?? dash,
    },
    { key: 'capabilities', header: i18n.instant('shippingProviders.columns.capabilities') },
    { key: 'has_credentials', header: i18n.instant('shippingProviders.columns.credentials') },
    { key: 'is_active', header: i18n.instant('shippingProviders.columns.status') },
    {
      key: 'vendor_label_purchase_enabled',
      header: i18n.instant('shippingProviders.vendorLabels.title'),
      cell: (row) =>
        i18n.instant(
          row.vendor_label_purchase_enabled === 1
            ? 'shippingProviders.vendorLabels.allowed'
            : 'shippingProviders.vendorLabels.blocked',
        ),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function providerFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'isActive',
      label: i18n.instant('shippingProviders.filters.status'),
      options: [
        { label: i18n.instant('status.active'), value: 1 },
        { label: i18n.instant('status.inactive'), value: 0 },
      ],
    },
  ];
}

export function credentialLabels(i18n: I18nService): Record<string, string> {
  return {
    true: i18n.instant('shippingProviders.credentials.stored'),
    false: i18n.instant('shippingProviders.credentials.none'),
  };
}

export function activeLabels(i18n: I18nService): Record<string, string> {
  return {
    true: i18n.instant('status.active'),
    false: i18n.instant('status.inactive'),
  };
}

/**
 * What the platform says the provider can do. Both are advertised capabilities,
 * not permissions — a store may still be unable to use one because its own role
 * lacks the key.
 */
export function capabilityLabels(i18n: I18nService): {
  labels: string;
  tracking: string;
  none: string;
} {
  return {
    labels: i18n.instant('shippingProviders.capabilities.labels'),
    tracking: i18n.instant('shippingProviders.capabilities.tracking'),
    none: i18n.instant('shippingProviders.capabilities.none'),
  };
}

// ---------------------------------------------------------------------------
// Rate quotes
// ---------------------------------------------------------------------------

export function rateQuoteColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<ProviderRateQuote>[] {
  const dash = i18n.instant('shippingProviders.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      key: 'provider',
      header: i18n.instant('shippingRateQuotes.columns.provider'),
      cell: (row) => row.provider?.name || `#${row.provider_id}`,
    },
    { key: 'amount', header: i18n.instant('shippingRateQuotes.columns.amount'), align: 'end' },
    {
      key: 'currency',
      header: i18n.instant('shippingRateQuotes.columns.currency'),
      cell: (row) => row.currency_code || `#${row.currency_id}`,
    },
    {
      key: 'shipment',
      header: i18n.instant('shippingRateQuotes.columns.shipment'),
      cell: (row) =>
        row.shipment_id ? row.shipment_tracking_number || `#${row.shipment_id}` : dash,
      reference: (row) => ({ type: 'shipment' as const, id: row.shipment_id }),
    },
    { key: 'expiry', header: i18n.instant('shippingRateQuotes.columns.expiry') },
    {
      key: 'created_at',
      header: i18n.instant('shippingRateQuotes.columns.createdAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function rateQuoteFilters(
  i18n: I18nService,
  providerSource: EntitySelectSource,
): readonly FilterDefinition[] {
  return [
    {
      kind: 'entity',
      key: 'providerId',
      label: i18n.instant('shippingRateQuotes.filters.provider'),
      source: providerSource,
    },
  ];
}

export function expiryLabels(i18n: I18nService): Record<string, string> {
  return {
    expired: i18n.instant('shippingRateQuotes.expiry.expired'),
    valid: i18n.instant('shippingRateQuotes.expiry.valid'),
  };
}
