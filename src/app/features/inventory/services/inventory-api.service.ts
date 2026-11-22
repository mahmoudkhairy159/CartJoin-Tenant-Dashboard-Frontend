import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  InventoryAdjustment,
  InventoryAdjustmentPayload,
  InventoryBalance,
  InventoryLocation,
  InventoryLocationPayload,
  InventoryMovement,
} from '@domain/models/inventory.model';
import {
  InventoryAdjustmentListQuery,
  InventoryBalanceListQuery,
  InventoryLocationListQuery,
  InventoryMovementListQuery,
} from '../models/inventory-filters.model';
import {
  inventoryAdjustmentListParams,
  inventoryBalanceListParams,
  inventoryLocationListParams,
  inventoryMovementListParams,
} from './inventory-query.util';

export interface InventoryWriteOptions {
  context?: HttpContext;
}

/** One page is plenty for a picker; search narrows it server-side. */
const LOCATION_OPTIONS_PAGE_SIZE = 50;

/**
 * Stock, from `Modules/Inventory/routes/tenant-api.php`:
 *
 * ```php
 * inventory/locations      index store show update destroy
 * inventory/balances       index show/{variantId}
 * inventory/adjustments    index store show
 * inventory/movements      index
 * ```
 *
 * **One service for four resources**, because they are one subject and three of
 * them are read-only projections of what the fourth does. Composing `ApiClient`
 * rather than extending `CrudApiService` keeps the asymmetry explicit: there is
 * no `updateAdjustment`, no `destroyMovement` and no export anywhere, so no
 * inherited method can offer one.
 *
 * Note the routes are declared with `Route::controller(...)->prefix(...)`
 * rather than `apiResource`, which is why balances show takes a **variant** id
 * in the path, not the balance's own id.
 */
@Injectable({ providedIn: 'root' })
export class InventoryApiService {
  private readonly api = inject(ApiClient);

  private readonly locationsPath = 'inventory/locations';
  private readonly balancesPath = 'inventory/balances';
  private readonly adjustmentsPath = 'inventory/adjustments';
  private readonly movementsPath = 'inventory/movements';

  // ------------------------------------------------------------------
  // Locations — the only writable resource here
  // ------------------------------------------------------------------

  /**
   * `options` exists for the location lookup, which reads this list
   * speculatively and must stay silent when the role cannot see locations.
   */
  listLocations(
    query: InventoryLocationListQuery = {},
    options: InventoryWriteOptions = {},
  ): Observable<Paginated<InventoryLocation> | undefined> {
    return this.api.get<Paginated<InventoryLocation>>(this.locationsPath, {
      ...options,
      params: toQueryParams(inventoryLocationListParams(query)),
    });
  }

  showLocation(id: number): Observable<InventoryLocation | undefined> {
    return this.api.get<InventoryLocation>(`${this.locationsPath}/${id}`);
  }

  createLocation(
    payload: InventoryLocationPayload,
    options: InventoryWriteOptions = {},
  ): Observable<InventoryLocation | undefined> {
    return this.api.post<InventoryLocation>(this.locationsPath, payload, options);
  }

  updateLocation(
    id: number,
    payload: InventoryLocationPayload,
    options: InventoryWriteOptions = {},
  ): Observable<InventoryLocation | undefined> {
    return this.api.put<InventoryLocation>(`${this.locationsPath}/${id}`, payload, options);
  }

  destroyLocation(id: number): Observable<void | undefined> {
    return this.api.delete<void>(`${this.locationsPath}/${id}`);
  }

  /**
   * Options for a location picker, built from the list.
   *
   * Locations have no `list-dropdown` route, so this projects the index the
   * same way the brand picker does. Only active locations are offered: a
   * disabled location is not somewhere to newly file stock.
   *
   * The label is the code, which is unique per store and is what the free-text
   * search on every inventory screen actually matches.
   */
  locationOptionsSource(
    query: { search?: string; page?: number; per_page?: number } = {},
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.listLocations({
      search: query.search,
      page: query.page,
      per_page: query.per_page ?? LOCATION_OPTIONS_PAGE_SIZE,
      isActive: 1,
    }).pipe(
      map((page) =>
        page
          ? {
              ...page,
              items: page.items.map((location) => ({
                id: location.id,
                name: locationLabel(location),
              })),
            }
          : undefined,
      ),
    );
  }

  transfer(payload: {
    idempotency_key: string;
    variant_id: number;
    from_location_id: number;
    to_location_id: number;
    quantity: number;
  }) {
    return this.api.post<{ id: number }>('inventory/transfers', payload);
  }

  // ------------------------------------------------------------------
  // Balances — read-only; nothing writes a balance directly
  // ------------------------------------------------------------------

  listBalances(
    query: InventoryBalanceListQuery = {},
  ): Observable<Paginated<InventoryBalance> | undefined> {
    return this.api.get<Paginated<InventoryBalance>>(this.balancesPath, {
      params: toQueryParams(inventoryBalanceListParams(query)),
    });
  }

  /**
   * The balance for one **variant**, not one balance row.
   *
   * `InventoryBalanceController::show` does `where('variant_id', $variantId)
   * ->firstOrFail()`, so a variant stocked at two locations returns whichever
   * row comes first. Prefer the index filtered by `variantId` when a variant
   * may be in more than one place.
   */
  showBalanceForVariant(variantId: number): Observable<InventoryBalance | undefined> {
    return this.api.get<InventoryBalance>(`${this.balancesPath}/${variantId}`);
  }

  // ------------------------------------------------------------------
  // Adjustments — create and read; never update, never delete
  // ------------------------------------------------------------------

  listAdjustments(
    query: InventoryAdjustmentListQuery = {},
  ): Observable<Paginated<InventoryAdjustment> | undefined> {
    return this.api.get<Paginated<InventoryAdjustment>>(this.adjustmentsPath, {
      params: toQueryParams(inventoryAdjustmentListParams(query)),
    });
  }

  showAdjustment(id: number): Observable<InventoryAdjustment | undefined> {
    return this.api.get<InventoryAdjustment>(`${this.adjustmentsPath}/${id}`);
  }

  /**
   * Posts an adjustment and applies it in the same transaction.
   *
   * A variant the store does not own comes back as **404**, not 422 — the
   * controller answers that way deliberately so a foreign id is
   * indistinguishable from a missing one. The form treats it as a validation
   * problem for the operator rather than a dead page.
   */
  createAdjustment(
    payload: InventoryAdjustmentPayload,
    options: InventoryWriteOptions = {},
  ): Observable<InventoryAdjustment | undefined> {
    return this.api.post<InventoryAdjustment>(this.adjustmentsPath, payload, options);
  }

  // ------------------------------------------------------------------
  // Movements — index only
  // ------------------------------------------------------------------

  listMovements(
    query: InventoryMovementListQuery = {},
  ): Observable<Paginated<InventoryMovement> | undefined> {
    return this.api.get<Paginated<InventoryMovement>>(this.movementsPath, {
      params: toQueryParams(inventoryMovementListParams(query)),
    });
  }
}

/** Code first: it is unique per store and is what search matches. */
export function locationLabel(location: InventoryLocation): string {
  return location.name ? `${location.code} — ${location.name}` : location.code;
}
