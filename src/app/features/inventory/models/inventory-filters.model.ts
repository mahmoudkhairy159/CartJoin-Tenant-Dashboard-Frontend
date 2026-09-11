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
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * Each of the four inventory controllers hand-writes its own `$request->only()`
 * whitelist, so the filter sets differ per resource and are declared
 * separately rather than shared.
 *
 * **`dateRange` is whitelisted on adjustments, movements, locations and
 * balances but is exposed nowhere.** The shared filter bar carries scalar
 * values through the URL and has no date-pair control, the same call already
 * made for categories, brands and taxes.
 *
 * **Nothing in this feature is sortable.** None of the four controllers reads
 * `sortBy`/`sortDirection`: three paginate a filtered query directly and the
 * fourth (locations) goes through the base controller, whose default allowlist
 * the module does not override. Movements are ordered newest-first
 * server-side; the rest come back in insertion order.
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
}

export const INVENTORY_ADJUSTMENT_FILTER_SPEC: FilterSpec<InventoryAdjustmentFilters> = {
  status: intEnumQueryValue(InventoryAdjustmentStatusValues),
  locationId: positiveIntegerQueryValue,
};

export type InventoryAdjustmentListQuery = ListQuery<InventoryAdjustmentFilters>;

// ---------------------------------------------------------------------------
// Movements — `InventoryMovementController::index()`
// ---------------------------------------------------------------------------

export interface InventoryMovementFilters {
  type: InventoryMovementType;
  variantId: number;
  locationId: number;
}

export const INVENTORY_MOVEMENT_FILTER_SPEC: FilterSpec<InventoryMovementFilters> = {
  type: intEnumQueryValue(InventoryMovementTypeValues),
  variantId: positiveIntegerQueryValue,
  locationId: positiveIntegerQueryValue,
};

export type InventoryMovementListQuery = ListQuery<InventoryMovementFilters>;
