import { HttpContext } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { ProductPrice, ProductPricePayload } from '@domain/models/pricing.model';
import { ListQuerySort } from '@shared/utils/list-query';
import {
  PRODUCT_PRICE_SORTABLE_COLUMNS,
  ProductPriceListQuery,
} from '../models/product-price-filters.model';

export interface ProductPriceWriteOptions {
  context?: HttpContext;
}

/**
 * `Modules/Pricing/routes/tenant-api.php` — one plain `apiResource`, on its
 * bare path (`/product-prices`, no module prefix).
 *
 * The tenant surface is narrower than it looks: the index is scoped to
 * `vendor_id IS NULL`, so a store sees only the price rules it owns, never a
 * vendor's. Both that scope and `tenant_id` are stamped from the auth context.
 *
 * No toggle, no export, no dropdown — the five verbs and nothing else.
 */
@Injectable({ providedIn: 'root' })
export class ProductPricesApiService extends CrudApiService<ProductPrice> {
  constructor(api: ApiClient) {
    super(api, 'product-prices');
  }

  listRecords(query: ProductPriceListQuery = {}): Observable<Paginated<ProductPrice> | undefined> {
    return this.list(productPriceListParams(query));
  }

  createRecord(
    payload: ProductPricePayload,
    options: ProductPriceWriteOptions = {},
  ): Observable<ProductPrice | undefined> {
    return this.api.post<ProductPrice>(this.resourcePath, payload, options);
  }

  updateRecord(
    id: number,
    payload: ProductPricePayload,
    options: ProductPriceWriteOptions = {},
  ): Observable<ProductPrice | undefined> {
    return this.api.put<ProductPrice>(`${this.resourcePath}/${id}`, payload, options);
  }

  /** No `toggle-is-active` route exists; `is_active` is not writable at all. */
  override toggleActive(): never {
    throw new Error('Product prices have no toggle route, and is_active is not writable.');
  }

  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  override readonly downloadSyncExport = undefined as never;
}

export function productPriceSortParams(
  sort: ListQuerySort | undefined,
): Record<string, QueryParamValue> {
  if (!sort || !(PRODUCT_PRICE_SORTABLE_COLUMNS as readonly string[]).includes(sort.field)) {
    return {};
  }
  return { sortBy: sort.field, sortDirection: sort.direction };
}

/** `priceRange` and `dateRange` are whitelisted but have no control; omitted. */
export function productPriceListParams(
  query: ProductPriceListQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    variantId: query.variantId,
    type: query.type,
    minQty: query.minQty,
    active: query.active,
    ...productPriceSortParams(query.sort),
  };
}
