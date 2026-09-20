import {
  InventoryAdjustmentStatus,
  InventoryAdjustmentStatusValues,
} from '@domain/enums/inventory-adjustment-status';
import {
  InventoryLocationType,
  InventoryLocationTypeValues,
} from '@domain/enums/inventory-location-type';
import {
  InventoryMovementType,
  InventoryMovementTypeValues,
} from '@domain/enums/inventory-movement-type';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  twoElementRangeQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * Each of the four inventory controllers hand-writes its own `$request->only()`
 * whitelist, so the filter sets differ per resource and are declared
 * separately rather than shared.
 *
 * **`dateRange` is whitelisted on adjustments and movements only** — the
 * locations and balances controllers do not pass it through, so it is exposed
 * on those two screens and absent from the other two. Every implementation is
 * `whereBetween('created_at', $dates)` and ignores anything that is not
 * exactly two elements, so it has to reach Laravel as `dateRange[0]`/
 * `dateRange[1]`; `inventory-query.util.ts` owns that.
 *
 * **Only locations sort.** Balances, adjustments and movements paginate a
 * filtered query directly and never read `sortBy`/`sortDirection`; movements
 * are ordered newest-first server-side, the rest come back in insertion order.
 * Locations go through `BaseController::handleIndex`, so they sort by
 * {@link INVENTORY_LOCATION_SORTABLE_COLUMNS}.
 */

/**
 * What free-text search actually matches, per resource. All four controllers
 * whitelist `search`, but each filter class looks at different columns, and
 * none of them looks at a product or a variant:
 *
 * | Screen      | Matches                                          |
 * |-------------|--------------------------------------------------|
 * | Locations   | the location's own code and translated name       |
 * | Balances    | the **location's** code and name — nothing else    |
 * | Adjustments | reason, notes, and the location's code and name    |
 * | Movements   | reason, and the location's code and name           |
 *
 * So a variant SKU never matches anywhere. Each screen's search hint says what
 * that screen searches, rather than leaving the operator to guess.
 *
 * Every one of the four also has an `orWhereHas('tenant', ...)` branch on the
 * store's own name and code. On this guard that branch is always the acting
 * store, so searching for your own store's name matches **every** row instead
 * of none. Nothing to fix client-side; worth knowing when a search looks broken.
 */

// ---------------------------------------------------------------------------
// Locations — `InventoryLocationController::indexFilters()`
// ---------------------------------------------------------------------------

export interface InventoryLocationFilters {
  type: InventoryLocationType;
  isActive: 0 | 1;
}

export const INVENTORY_LOCATION_FILTER_SPEC: FilterSpec<InventoryLocationFilters> = {
  type: intEnumQueryValue(InventoryLocationTypeValues),
  isActive: zeroOrOneQueryValue,
};

export type InventoryLocationListQuery = ListQuery<InventoryLocationFilters>;

/**
 * `BaseController::indexSortableColumns()` — the base three plus the domain
 * columns that physically exist on `inventory_locations`.
 * `name` lives on `inventory_location_translations` and is not sortable.
 */
export const INVENTORY_LOCATION_SORTABLE_COLUMNS = [
  'id',
  'created_at',
  'updated_at',
  'code',
  'type',
  'is_active',
] as const;

// ---------------------------------------------------------------------------
// Balances — `InventoryBalanceController::index()`
// ---------------------------------------------------------------------------

export interface InventoryBalanceFilters {
  variantId: number;
  locationId: number;
  /** `(on_hand - reserved) <= low_stock_threshold` with a threshold set. */
  lowStock: 0 | 1;
}

export const INVENTORY_BALANCE_FILTER_SPEC: FilterSpec<InventoryBalanceFilters> = {
  variantId: positiveIntegerQueryValue,
  locationId: positiveIntegerQueryValue,
  lowStock: zeroOrOneQueryValue,
};

export type InventoryBalanceListQuery = ListQuery<InventoryBalanceFilters>;

// ---------------------------------------------------------------------------
// Adjustments — `InventoryAdjustmentController::index()`
// ---------------------------------------------------------------------------

export interface InventoryAdjustmentFilters {
  status: InventoryAdjustmentStatus;
  locationId: number;
  /** `whereBetween('created_at', $dates)` — exactly two elements or ignored. */
  dateRange: readonly [string, string];
}

export const INVENTORY_ADJUSTMENT_FILTER_SPEC: FilterSpec<InventoryAdjustmentFilters> = {
  status: intEnumQueryValue(InventoryAdjustmentStatusValues),
  locationId: positiveIntegerQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type InventoryAdjustmentListQuery = ListQuery<InventoryAdjustmentFilters>;

// ---------------------------------------------------------------------------
// Movements — `InventoryMovementController::index()`
// ---------------------------------------------------------------------------

export interface InventoryMovementFilters {
  type: InventoryMovementType;
  variantId: number;
  locationId: number;
  /** `whereBetween('created_at', $dates)` — exactly two elements or ignored. */
  dateRange: readonly [string, string];
}

export const INVENTORY_MOVEMENT_FILTER_SPEC: FilterSpec<InventoryMovementFilters> = {
  type: intEnumQueryValue(InventoryMovementTypeValues),
  variantId: positiveIntegerQueryValue,
  locationId: positiveIntegerQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type InventoryMovementListQuery = ListQuery<InventoryMovementFilters>;
