import { QueryParamValue } from '@core/api/query-params.util';
import { rangeQueryParams, sortQueryParams } from '@shared/utils/list-query';
import {
  INVENTORY_LOCATION_SORTABLE_COLUMNS,
  InventoryAdjustmentListQuery,
  InventoryBalanceListQuery,
  InventoryLocationListQuery,
  InventoryMovementListQuery,
} from '../models/inventory-filters.model';

/**
 * ⚠️ **The four inventory endpoints do not agree on the page-size parameter.**
 *
 * Locations go through `BaseController::handleIndex`, which reads
 * `$request->get('per_page', 10)`. The other three are hand-written
 * controllers that read `$request->input('perPage', 15)` — camelCase, and a
 * different default.
 *
 * Sending the wrong one is silent: the page size is simply ignored and the
 * server's default applies, so a "50 per page" selection quietly returns 15.
 * That is why each builder below spells its own key out rather than sharing a
 * paging helper.
 *
 * The rest of the application keeps tracking the value as `query.per_page`
 * internally, so the pager, URL sync and filter bar are unaffected. Only the
 * wire key differs.
 */

/**
 * ⚠️ **`dateRange` must go out as a real two-element query array**
 * (`dateRange[0]`/`dateRange[1]`). Every inventory filter class returns the
 * builder untouched unless `count($dates) === 2`, so a comma-joined scalar
 * would silently filter nothing. Only the adjustments and movements
 * controllers whitelist the key; locations and balances drop it.
 */

/** The base controller's key and default. */
const LOCATION_PAGE_SIZE = 10;

/** What the three hand-written controllers default to. */
const HAND_WRITTEN_PAGE_SIZE = 15;

export function inventoryLocationListParams(
  query: InventoryLocationListQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? LOCATION_PAGE_SIZE,
    search: query.search,
    type: query.type,
    isActive: query.isActive,
    ...sortQueryParams(query.sort, INVENTORY_LOCATION_SORTABLE_COLUMNS),
  };
}

export function inventoryBalanceListParams(
  query: InventoryBalanceListQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    perPage: query.per_page ?? HAND_WRITTEN_PAGE_SIZE,
    search: query.search,
    variantId: query.variantId,
    locationId: query.locationId,
    lowStock: query.lowStock,
  };
}

export function inventoryAdjustmentListParams(
  query: InventoryAdjustmentListQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    perPage: query.per_page ?? HAND_WRITTEN_PAGE_SIZE,
    search: query.search,
    status: query.status,
    locationId: query.locationId,
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}

export function inventoryMovementListParams(
  query: InventoryMovementListQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    perPage: query.per_page ?? HAND_WRITTEN_PAGE_SIZE,
    search: query.search,
    type: query.type,
    variantId: query.variantId,
    locationId: query.locationId,
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}
