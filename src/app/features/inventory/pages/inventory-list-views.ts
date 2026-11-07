import { I18nService } from '@core/i18n/i18n.service';
import { InventoryAdjustmentStatus } from '@domain/enums/inventory-adjustment-status';
import { InventoryLocationTypeValues } from '@domain/enums/inventory-location-type';
import {
  InventoryMovementType,
  InventoryMovementTypeValues,
} from '@domain/enums/inventory-movement-type';
import {
  InventoryAdjustment,
  InventoryBalance,
  InventoryLocation,
  InventoryMovement,
} from '@domain/models/inventory.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { EntityType } from '@shared/utils/entity-destinations';
import { statusTone } from '@shared/utils/status-tone';

/**
 * Columns and filters for the four inventory screens.
 *
 * Two conventions run through all of them:
 *
 * - **Enums render from the label the API already sent.** Location type,
 *   adjustment status and movement type all arrive as `{ value, label }` with
 *   the label resolved in the request's locale, so there is no client-side
 *   label map to drift out of step with the backend. The generated enums are
 *   still used for filter options, where a value is needed before any row has
 *   been fetched.
 * - **Location names come from the response**, with the shared lookup covering
 *   older responses.
 */

type LocationLabelFn = (id: number | null | undefined) => string | null;

function locationCell(resolve: LocationLabelFn, dash: string, kind: string) {
  return (id: number | null | undefined): string =>
    resolve(id) || (id ? `${kind} #${id}` : dash);
}

// ---------------------------------------------------------------------------
// Locations
// ---------------------------------------------------------------------------

export function inventoryLocationColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<InventoryLocation>[] {
  const dash = i18n.instant('inventory.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'code',
      header: i18n.instant('inventory.locations.columns.code'),
      cell: (row) => row.code,
    },
    {
      key: 'name',
      header: i18n.instant('inventory.locations.columns.name'),
      cell: (row) => row.name ?? dash,
    },
    { key: 'type', header: i18n.instant('inventory.locations.columns.type') },
    {
      reference: (row) => ({ type: 'tenant-branch' as const, id: row.tenant_branch_id }),
      key: 'tenant_branch_id',
      header: i18n.instant('inventory.locations.columns.branch'),
      cell: (row) => row.tenant_branch_id ? (row.branch_name || `${i18n.instant('relationships.branch')} #${row.tenant_branch_id}`) : dash,
    },
    { key: 'is_active', header: i18n.instant('inventory.locations.columns.status') },
    {
      key: 'created_at',
      header: i18n.instant('inventory.locations.columns.createdAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function inventoryLocationFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'type',
      label: i18n.instant('inventory.locations.filters.type'),
      options: InventoryLocationTypeValues.map((value) => ({
        label: i18n.instant(`inventory.locationTypes.${value}`),
        value,
      })),
    },
    {
      key: 'isActive',
      label: i18n.instant('inventory.locations.filters.status'),
      options: [
        { label: i18n.instant('status.active'), value: 1 },
        { label: i18n.instant('status.inactive'), value: 0 },
      ],
    },
  ];
}

export function inventoryLocationStatusLabels(i18n: I18nService): Record<string, string> {
  return {
    true: i18n.instant('status.active'),
    false: i18n.instant('status.inactive'),
  };
}

// ---------------------------------------------------------------------------
// Balances
// ---------------------------------------------------------------------------

export function inventoryBalanceColumns(
  i18n: I18nService,
  locale: string,
  resolveLocation: LocationLabelFn,
): readonly DataTableColumn<InventoryBalance>[] {
  const dash = i18n.instant('inventory.emptyValue');
  const location = locationCell(resolveLocation, dash, i18n.instant('relationships.location'));

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      reference: (row) => ({ type: 'product', id: row.product_id }),
      key: 'variant_id',
      header: i18n.instant('inventory.balances.columns.variant'),
      cell: (row) => row.variant_sku || row.product_name || `${i18n.instant('relationships.variant')} #${row.variant_id}`,
      align: 'end',
    },
    {
      key: 'location_id',
      header: i18n.instant('inventory.balances.columns.location'),
      cell: (row) => row.location_name || location(row.location_id),
    },
    { key: 'on_hand', header: i18n.instant('inventory.balances.columns.onHand'), align: 'end' },
    { key: 'reserved', header: i18n.instant('inventory.balances.columns.reserved'), align: 'end' },
    {
      key: 'available',
      header: i18n.instant('inventory.balances.columns.available'),
      align: 'end',
    },
    {
      key: 'low_stock_threshold',
      header: i18n.instant('inventory.balances.columns.threshold'),
      cell: (row) => row.low_stock_threshold ?? dash,
      align: 'end',
    },
    { key: 'is_low_stock', header: i18n.instant('inventory.balances.columns.status') },
    {
      key: 'updated_at',
      header: i18n.instant('inventory.balances.columns.updatedAt'),
      cell: (row) => formatBackendUtcDateTime(row.updated_at, locale, 'medium', dash),
    },
  ];
}

export function inventoryBalanceFilters(
  i18n: I18nService,
  locationSource: EntitySelectSource,
): readonly FilterDefinition[] {
  return [
    {
      kind: 'entity',
      key: 'locationId',
      label: i18n.instant('inventory.balances.filters.location'),
      source: locationSource,
    },
    {
      key: 'lowStock',
      label: i18n.instant('inventory.balances.filters.lowStock'),
      options: [
        { label: i18n.instant('inventory.balances.filters.lowStockOnly'), value: 1 },
        { label: i18n.instant('inventory.balances.filters.allStock'), value: 0 },
      ],
    },
  ];
}

export function inventoryBalanceStatusVariant(isLowStock: boolean): StatusChipVariant {
  return isLowStock ? 'danger' : 'success';
}

export function inventoryBalanceStatusLabels(i18n: I18nService): Record<string, string> {
  return {
    true: i18n.instant('inventory.balances.status.low'),
    false: i18n.instant('inventory.balances.status.healthy'),
  };
}

// ---------------------------------------------------------------------------
// Adjustments
// ---------------------------------------------------------------------------

export function inventoryAdjustmentColumns(
  i18n: I18nService,
  locale: string,
  resolveLocation: LocationLabelFn,
): readonly DataTableColumn<InventoryAdjustment>[] {
  const dash = i18n.instant('inventory.emptyValue');
  const location = locationCell(resolveLocation, dash, i18n.instant('relationships.location'));

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'reason',
      header: i18n.instant('inventory.adjustments.columns.reason'),
      cell: (row) => row.reason,
    },
    {
      key: 'location_id',
      header: i18n.instant('inventory.adjustments.columns.location'),
      cell: (row) => row.location_name || location(row.location_id),
    },
    { key: 'items', header: i18n.instant('inventory.adjustments.columns.lines'), align: 'end' },
    { key: 'net', header: i18n.instant('inventory.adjustments.columns.net'), align: 'end' },
    { key: 'status', header: i18n.instant('inventory.adjustments.columns.status') },
    {
      key: 'created_at',
      header: i18n.instant('inventory.adjustments.columns.createdAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function inventoryAdjustmentFilters(
  i18n: I18nService,
  locationSource: EntitySelectSource,
): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('inventory.adjustments.filters.status'),
      options: [
        {
          label: i18n.instant('inventory.adjustmentStatuses.1'),
          value: InventoryAdjustmentStatus.PENDING,
        },
        {
          label: i18n.instant('inventory.adjustmentStatuses.2'),
          value: InventoryAdjustmentStatus.APPLIED,
        },
      ],
    },
    {
      kind: 'entity',
      key: 'locationId',
      label: i18n.instant('inventory.adjustments.filters.location'),
      source: locationSource,
    },
    {
      // `whereBetween('created_at', $dates)`. The URL carries the pair as one
      // `from,to` scalar and the query builder splits it into the
      // `dateRange[0]`/`dateRange[1]` array Laravel requires.
      kind: 'text',
      key: 'dateRange',
      label: i18n.instant('inventory.adjustments.filters.dateRange'),
      placeholder: i18n.instant('inventory.adjustments.filters.dateRangePlaceholder'),
      dir: 'ltr',
    },
  ];
}

/** Applied is settled; pending has not touched a balance yet. */
export function inventoryAdjustmentStatusVariant(
  status: InventoryAdjustmentStatus,
): StatusChipVariant {
  return status === InventoryAdjustmentStatus.APPLIED ? 'success' : 'warning';
}

/** The signed total of an adjustment's lines — what it did to stock overall. */
export function adjustmentNetChange(adjustment: InventoryAdjustment): number {
  return (adjustment.items ?? []).reduce((total, item) => total + item.quantity_change, 0);
}

// ---------------------------------------------------------------------------
// Movements
// ---------------------------------------------------------------------------

export function inventoryMovementColumns(
  i18n: I18nService,
  locale: string,
  resolveLocation: LocationLabelFn,
): readonly DataTableColumn<InventoryMovement>[] {
  const dash = i18n.instant('inventory.emptyValue');
  const location = locationCell(resolveLocation, dash, i18n.instant('relationships.location'));

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      key: 'created_at',
      header: i18n.instant('inventory.movements.columns.when'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'type', header: i18n.instant('inventory.movements.columns.type') },
    {
      reference: (row) => ({ type: 'product', id: row.product_id }),
      key: 'variant_id',
      header: i18n.instant('inventory.movements.columns.variant'),
      cell: (row) => row.variant_sku || row.product_name || `${i18n.instant('relationships.variant')} #${row.variant_id}`,
      align: 'end',
    },
    {
      key: 'location_id',
      header: i18n.instant('inventory.movements.columns.location'),
      cell: (row) => row.location_name || location(row.location_id),
    },
    { key: 'quantity', header: i18n.instant('inventory.movements.columns.quantity'), align: 'end' },
    {
      key: 'reason',
      header: i18n.instant('inventory.movements.columns.reason'),
      cell: (row) => row.reason ?? dash,
    },
    {
      // Polymorphic: only the adjustment morph has a detail page here, so
      // every other reference keeps its label and no link (`id: null`).
      reference: (row) => {
        const type = movementReferenceEntityType(row.reference_type);
        return { type: type ?? 'inventory-adjustment', id: type ? row.reference_id : null };
      },
      key: 'reference',
      header: i18n.instant('inventory.movements.columns.reference'),
    },
  ];
}

/**
 * Maps a movement's `reference_type` morph to a destination.
 *
 * The column stores a PHP class name — an FQCN, or a morph alias when the
 * model defines one — never a route, so nothing is inferred from its shape
 * beyond the basename the label already shows. On this surface only the
 * adjustment resolves: a reservation, an order or a return is a real reference
 * with no tenant-side detail page, so it stays readable text.
 */
export function movementReferenceEntityType(
  referenceType: string | null | undefined,
): EntityType | null {
  if (!referenceType) {
    return null;
  }
  switch (referenceType.split('\\').pop()) {
    case 'InventoryAdjustment':
      return 'inventory-adjustment';
    default:
      return null;
  }
}

export function inventoryMovementFilters(
  i18n: I18nService,
  locationSource: EntitySelectSource,
): readonly FilterDefinition[] {
  return [
    {
      key: 'type',
      label: i18n.instant('inventory.movements.filters.type'),
      options: InventoryMovementTypeValues.map((value) => ({
        label: i18n.instant(`inventory.movementTypes.${value}`),
        value,
      })),
    },
    {
      kind: 'entity',
      key: 'locationId',
      label: i18n.instant('inventory.movements.filters.location'),
      source: locationSource,
    },
    {
      // `whereBetween('created_at', $dates)`. The URL carries the pair as one
      // `from,to` scalar and the query builder splits it into the
      // `dateRange[0]`/`dateRange[1]` array Laravel requires.
      kind: 'text',
      key: 'dateRange',
      label: i18n.instant('inventory.movements.filters.dateRange'),
      placeholder: i18n.instant('inventory.movements.filters.dateRangePlaceholder'),
      dir: 'ltr',
    },
  ];
}

/**
 * Anything that removes stock reads as a withdrawal.
 *
 * The enum has nine members and three of them are outbound. `quantity` is
 * signed, but the type is the clearer signal and is what the chip colours on.
 */
export function inventoryMovementVariant(type: InventoryMovementType): StatusChipVariant {
  return statusTone(type, {
    positive: [
      InventoryMovementType.IN,
      InventoryMovementType.TRANSFER_IN,
      InventoryMovementType.ADJUSTMENT_IN,
      InventoryMovementType.RETURN,
    ],
    negative: [
      InventoryMovementType.OUT,
      InventoryMovementType.TRANSFER_OUT,
      InventoryMovementType.ADJUSTMENT_OUT,
    ],
  });
}

/**
 * `reference_type` is a fully-qualified PHP class name. The tail is the only
 * part that means anything to an operator, and nothing resolves it to a title.
 */
export function referenceLabel(movement: InventoryMovement, dash: string): string {
  if (!movement.reference_type) {
    return dash;
  }
  const basename = movement.reference_type.split('\\').pop() ?? movement.reference_type;
  return movement.reference_id === null ? basename : `${basename} #${movement.reference_id}`;
}
