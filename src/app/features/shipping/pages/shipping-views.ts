import { I18nService } from '@core/i18n/i18n.service';
import { ShipmentStatus, ShipmentStatusValues } from '@domain/enums/shipment-status';
import { ShippingMethodType, ShippingMethodTypeValues } from '@domain/enums/shipping-method-type';
import {
  Shipment,
  ShippingMethod,
  ShippingRate,
  ShippingZone,
} from '@domain/models/shipping.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition, FilterOption } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

/**
 * Columns and filters for the four shipping screens.
 *
 * Two conventions run through all of them:
 *
 * - **Enums render from the label the API already sent** where there is one.
 *   Method type and shipment status both arrive as `{ value, label }` with the
 *   label resolved in the request's locale, so `type_label` and `status_label`
 *   are preferred and the generated map is only the fallback for a row that
 *   predates a value.
 * - **Decimals are rendered, never computed.** Rates and bounds are strings and
 *   are printed as they arrived.
 */

const ACTIVE_OPTIONS = (i18n: I18nService): readonly FilterOption[] => [
  { label: i18n.instant('status.active'), value: 1 },
  { label: i18n.instant('status.inactive'), value: 0 },
];

// ---------------------------------------------------------------------------
// Zones
// ---------------------------------------------------------------------------

export function zoneColumns(i18n: I18nService): readonly DataTableColumn<ShippingZone>[] {
  const dash = i18n.instant('shipping.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
      reference: (row) => ({ type: 'shipping-zone' as const, id: row.id }),
    },
    { key: 'name', header: i18n.instant('shippingZones.columns.name') },
    {
      key: 'regions',
      header: i18n.instant('shippingZones.columns.regions'),
      cell: (row) => row.regions?.length ?? 0,
      align: 'end',
    },
    {
      key: 'methods_count',
      header: i18n.instant('shippingZones.columns.methods'),
      // `withCount` is not applied on the index, so this is usually absent —
      // showing a dash beats showing a confident zero.
      cell: (row) => row.methods_count ?? dash,
      align: 'end',
    },
    {
      key: 'sort_order',
      header: i18n.instant('shippingZones.columns.sortOrder'),
      align: 'end',
    },
    { key: 'is_active', header: i18n.instant('shippingZones.columns.status') },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function zoneFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'isActive',
      label: i18n.instant('shippingZones.filters.status'),
      options: ACTIVE_OPTIONS(i18n),
    },
  ];
}

/** The three geo levels a region may point at, for the region editor. */
export function regionTypeLabels(i18n: I18nService): Record<string, string> {
  return {
    country: i18n.instant('shippingZones.regionTypes.country'),
    state: i18n.instant('shippingZones.regionTypes.state'),
    city: i18n.instant('shippingZones.regionTypes.city'),
  };
}

// ---------------------------------------------------------------------------
// Methods
// ---------------------------------------------------------------------------

export function methodColumns(i18n: I18nService): readonly DataTableColumn<ShippingMethod>[] {
  const dash = i18n.instant('shipping.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
      reference: (row) => ({ type: 'shipping-method' as const, id: row.id }),
    },
    { key: 'name', header: i18n.instant('shippingMethods.columns.name') },
    {
      reference: (row) => ({ type: 'shipping-zone' as const, id: row.shipping_zone_id }),
      key: 'zone',
      header: i18n.instant('shippingMethods.columns.zone'),
      cell: (row) => row.shipping_zone?.name ?? `#${row.shipping_zone_id}`,
    },
    { key: 'type', header: i18n.instant('shippingMethods.columns.type') },
    {
      key: 'carrier',
      header: i18n.instant('shippingMethods.columns.carrier'),
      cell: (row) => row.carrier ?? dash,
    },
    {
      key: 'estimated_days',
      header: i18n.instant('shippingMethods.columns.estimatedDays'),
      cell: (row) => row.estimated_days ?? dash,
      align: 'end',
    },
    {
      key: 'rates',
      header: i18n.instant('shippingMethods.columns.rates'),
      cell: (row) => row.rates?.length ?? 0,
      align: 'end',
    },
    { key: 'is_active', header: i18n.instant('shippingMethods.columns.status') },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function methodFilters(
  i18n: I18nService,
  zoneSource: EntitySelectSource,
): readonly FilterDefinition[] {
  return [
    {
      key: 'type',
      label: i18n.instant('shippingMethods.filters.type'),
      options: ShippingMethodTypeValues.map((value) => ({
        label: i18n.instant(`shipping.methodTypes.${value}`),
        value,
      })),
    },
    {
      kind: 'entity',
      key: 'shippingZoneId',
      label: i18n.instant('shippingMethods.filters.zone'),
      source: zoneSource,
    },
    {
      key: 'isActive',
      label: i18n.instant('shippingMethods.filters.status'),
      options: ACTIVE_OPTIONS(i18n),
    },
  ];
}

export function methodTypeLabels(i18n: I18nService): Record<string | number, string> {
  return Object.fromEntries(
    ShippingMethodTypeValues.map((value) => [value, i18n.instant(`shipping.methodTypes.${value}`)]),
  );
}

/** `FREE` reads as a promise to the customer, so it is the one that stands out. */
export function methodTypeVariant(type: ShippingMethodType | null): StatusChipVariant {
  return type === ShippingMethodType.FREE ? 'success' : 'neutral';
}

// ---------------------------------------------------------------------------
// Rates
// ---------------------------------------------------------------------------

export function rateColumns(i18n: I18nService): readonly DataTableColumn<ShippingRate>[] {
  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      reference: (row) => ({ type: 'shipping-method' as const, id: row.shipping_method_id }),
      key: 'method',
      header: i18n.instant('shippingRates.columns.method'),
      cell: (row) => row.shipping_method?.name ?? `#${row.shipping_method_id}`,
    },
    { key: 'rate', header: i18n.instant('shippingRates.columns.rate'), align: 'end' },
    { key: 'priority', header: i18n.instant('shippingCharges.priority'), align: 'end' },
    { key: 'is_free', header: i18n.instant('shippingRates.columns.free') },
    {
      key: 'order_bounds',
      header: i18n.instant('shippingRates.columns.orderBounds'),
      cell: (row) => boundsLabel(i18n, row.min_order_amount, row.max_order_amount),
    },
    {
      key: 'weight_bounds',
      header: i18n.instant('shippingRates.columns.weightBounds'),
      cell: (row) => boundsLabel(i18n, row.min_weight, row.max_weight),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function rateFilters(
  i18n: I18nService,
  methodSource: EntitySelectSource,
): readonly FilterDefinition[] {
  return [
    {
      kind: 'entity',
      key: 'shippingMethodId',
      label: i18n.instant('shippingRates.filters.method'),
      source: methodSource,
    },
    {
      key: 'isFree',
      label: i18n.instant('shippingRates.filters.free'),
      options: [
        { label: i18n.instant('shippingRates.free.yes'), value: 1 },
        { label: i18n.instant('shippingRates.free.no'), value: 0 },
      ],
    },
  ];
}

export function freeLabels(i18n: I18nService): Record<string, string> {
  return {
    true: i18n.instant('shippingRates.free.yes'),
    false: i18n.instant('shippingRates.free.no'),
  };
}

/**
 * An unset bound means "no limit on that side", which is not the same as zero —
 * so an open end is rendered as such rather than filled in with a number the
 * backend never stored.
 */
export function boundsLabel(i18n: I18nService, min: string | null, max: string | null): string {
  if (min === null && max === null) {
    return i18n.instant('shippingRates.bounds.any');
  }
  if (min !== null && max !== null) {
    return i18n.instant('shippingRates.bounds.between', { from: min, to: max });
  }
  return min !== null
    ? i18n.instant('shippingRates.bounds.from', { from: min })
    : i18n.instant('shippingRates.bounds.upTo', { to: max });
}

// ---------------------------------------------------------------------------
// Shipments
// ---------------------------------------------------------------------------

export function shipmentColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<Shipment>[] {
  const dash = i18n.instant('shipping.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
      reference: (row) => ({ type: 'shipment' as const, id: row.id }),
    },
    {
      reference: (row) => ({ type: 'order' as const, id: row.order_id }),
      key: 'order',
      header: i18n.instant('shipments.columns.order'),
      cell: (row) => row.order?.order_number ?? `#${row.order_id}`,
    },
    { key: 'status', header: i18n.instant('shipments.columns.status') },
    {
      key: 'carrier',
      header: i18n.instant('shipments.columns.carrier'),
      cell: (row) => row.carrier ?? dash,
    },
    {
      key: 'tracking_number',
      header: i18n.instant('shipments.columns.tracking'),
      cell: (row) => row.tracking_number ?? dash,
    },
    {
      key: 'shipped_at',
      header: i18n.instant('shipments.columns.shippedAt'),
      cell: (row) => formatBackendUtcDateTime(row.shipped_at, locale, 'medium', dash),
    },
    {
      key: 'delivered_at',
      header: i18n.instant('shipments.columns.deliveredAt'),
      cell: (row) => formatBackendUtcDateTime(row.delivered_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function shipmentFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      kind: 'select',
      key: 'attentionOnly',
      label: i18n.instant('shippingCharges.attention'),
      options: [{ value: 1, label: i18n.instant('shippingCharges.attentionOnly') }],
    },
    {
      key: 'status',
      label: i18n.instant('shipments.filters.status'),
      options: ShipmentStatusValues.map((value) => ({
        label: i18n.instant(`shipping.shipmentStatuses.${value}`),
        value,
      })),
    },
  ];
}

export function shipmentStatusLabels(i18n: I18nService): Record<string | number, string> {
  return Object.fromEntries(
    ShipmentStatusValues.map((value) => [
      value,
      i18n.instant(`shipping.shipmentStatuses.${value}`),
    ]),
  );
}

/**
 * `RETURNED` is the one that needs a human to look, so it prompts; `DELIVERED`
 * is the happy end. Everything in between is simply in motion.
 */
export function shipmentStatusVariant(status: ShipmentStatus | null): StatusChipVariant {
  return statusTone(status, {
    positive: [ShipmentStatus.DELIVERED],
    negative: [ShipmentStatus.RETURNED],
    neutral: [ShipmentStatus.IN_TRANSIT, ShipmentStatus.DISPATCHED],
  });
}
