import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, throwError } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import {
  FlashSale,
  FlashSalePayload,
  FlashSaleProduct,
  FlashSaleProductPayload,
  validateFlashSaleImage,
} from '@domain/models/flash-sale.model';
import { FlashSalePageQuery, FlashSaleProductPageQuery } from '../models/flash-sale-filters.model';
import { flashSaleListParams, flashSaleProductListParams } from './flash-sale-query.util';

export interface FlashSaleWriteOptions {
  context?: HttpContext;
}

/**
 * Flash sales and their products, from
 * `Modules/FlashSale/routes/tenant-api.php`.
 *
 * Three route-file facts this service encodes:
 *
 * - **Status is only ever changed by a lifecycle route.** Neither write
 *   request accepts it, and each of `activate`, `end` and `cancel` answers a
 *   bare message rather than the record — so callers re-read.
 * - **A sale's product is deleted by `variant_id`**, which is the path
 *   segment, not by the flash-sale-product row's own id. Passing the row id
 *   would delete the wrong line or nothing at all.
 * - **Create sends multipart when an image is chosen**, because `image` is a
 *   real file upload.
 *
 */
@Injectable({ providedIn: 'root' })
export class FlashSalesApiService extends CrudApiService<FlashSale> {
  /** Status moves through the three lifecycle routes, not a toggle. */
  override readonly toggleActive = undefined as never;
  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  override readonly downloadSyncExport = undefined as never;
  override readonly startImport = undefined as never;
  override readonly startImportValidation = undefined as never;
  override readonly importValidationStatus = undefined as never;
  override readonly listDropdown = undefined as never;

  constructor() {
    super(inject(ApiClient), 'flash-sales');
  }

  scheduleOptions(): Observable<{ timezone: string } | undefined> {
    return this.api.get<{ timezone: string }>(`${this.resourcePath}/schedule-options`);
  }

  listRecords(query: FlashSalePageQuery = {}): Observable<Paginated<FlashSale> | undefined> {
    return this.list(flashSaleListParams(query));
  }

  showRecord(id: number): Observable<FlashSale | undefined> {
    return this.show(id);
  }

  /**
   * Multipart when an image is chosen, JSON otherwise.
   *
   * Translations travel locale-first (`en.name` / `en[name]`), the shape
   * `StoreFlashSaleRequest` validates — the same as the rest of the surface.
   */
  createRecord(
    payload: FlashSalePayload,
    options: FlashSaleWriteOptions = {},
  ): Observable<Pick<FlashSale, 'id'> | undefined> {
    if (!payload.image) {
      return this.api.post<Pick<FlashSale, 'id'>>(this.resourcePath, toJsonPayload(payload), options);
    }

    const message = validateFlashSaleImage(payload.image);
    if (message) {
      return throwError(() => imageError(message));
    }

    return this.api.post<Pick<FlashSale, 'id'>>(this.resourcePath, toFormData(payload), options);
  }

  updateRecord(
    id: number,
    payload: FlashSalePayload,
    options: FlashSaleWriteOptions = {},
  ): Observable<FlashSale | undefined> {
    if (!payload.image) {
      return this.api.put<FlashSale>(`${this.resourcePath}/${id}`, toJsonPayload(payload), options);
    }
    const message = validateFlashSaleImage(payload.image);
    return message
      ? throwError(() => imageError(message))
      : this.updateMultipart(id, toFormData(payload), options);
  }

  // ------------------------------------------------------------------
  // Lifecycle — three routes, three permission keys, bare messages
  // ------------------------------------------------------------------

  /** Draft → active. Gated by `flash-sales.activate`. */
  activate(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/activate`, undefined);
  }

  /** Active → ended. Gated by `flash-sales.end`. */
  end(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/end`, undefined);
  }

  /** Draft or active → cancelled. Gated by `flash-sales.cancel`. */
  cancel(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/cancel`, undefined);
  }

  // ------------------------------------------------------------------
  // Products — nested, and keyed by variant
  // ------------------------------------------------------------------

  listProducts(
    flashSaleId: number,
    query: FlashSaleProductPageQuery = {},
  ): Observable<Paginated<FlashSaleProduct> | undefined> {
    return this.api.get<Paginated<FlashSaleProduct>>(
      `${this.resourcePath}/${flashSaleId}/products`,
      { params: toQueryParams(flashSaleProductListParams(query)) },
    );
  }

  addProduct(
    flashSaleId: number,
    payload: FlashSaleProductPayload,
    options: FlashSaleWriteOptions = {},
  ): Observable<FlashSaleProduct | undefined> {
    return this.api.post<FlashSaleProduct>(
      `${this.resourcePath}/${flashSaleId}/products`,
      payload,
      options,
    );
  }

  updateProduct(
    id: number,
    variantId: number,
    payload: Omit<FlashSaleProductPayload, 'variant_id'>,
    options: FlashSaleWriteOptions = {},
  ): Observable<FlashSaleProduct | undefined> {
    return this.api.patch<FlashSaleProduct>(`${this.resourcePath}/${id}/products/${variantId}`, payload, options);
  }

  previewProducts(flashSaleId: number, products: FlashSaleProductPayload[]): Observable<unknown> {
    return this.api.post(`${this.resourcePath}/${flashSaleId}/products/bulk`, { products, preview: true });
  }

  addProducts(
    id: number,
    products: FlashSaleProductPayload[],
    options: FlashSaleWriteOptions = {},
  ): Observable<unknown> {
    return this.api.post(`${this.resourcePath}/${id}/products/bulk`, { products }, options);
  }

  /** **By variant id**, not by the flash-sale-product row's id. */
  removeProduct(flashSaleId: number, variantId: number): Observable<void | undefined> {
    return this.api.delete<void>(`${this.resourcePath}/${flashSaleId}/products/${variantId}`);
  }
}

/** The payload without its file, translations regrouped by locale. */
function toJsonPayload(payload: FlashSalePayload): Record<string, unknown> {
  const { image: _image, name, description, slug, ...rest } = payload;
  const body: Record<string, unknown> = { ...(rest as Record<string, unknown>) };

  for (const [locale, translation] of Object.entries(
    groupByLocale({ name, description, slug }),
  )) {
    body[locale] = translation;
  }

  return body;
}

/**
 * `{ name: { en, ar } }` → `{ en: { name }, ar: { name } }`.
 *
 * The backend reads translations locale-first; only the locales the caller
 * actually supplied a value for appear.
 */
function groupByLocale(
  fields: Record<string, Partial<Record<string, string | null>> | undefined>,
): Record<string, Record<string, string>> {
  const grouped: Record<string, Record<string, string>> = {};

  for (const [field, values] of Object.entries(fields)) {
    if (!values) {
      continue;
    }
    for (const [locale, value] of Object.entries(values)) {
      if (value === null || value === undefined) {
        continue;
      }
      grouped[locale] ??= {};
      grouped[locale][field] = value;
    }
  }

  return grouped;
}

/**
 * `en[name]`, `ar[description]`, … — the bracket form Laravel parses back into
 * the locale-first arrays the request rules expect.
 */
function toFormData(payload: FlashSalePayload): FormData {
  const body = new FormData();
  if (payload.publish !== undefined) body.append('publish', payload.publish ? '1' : '0');
  if (payload.allows_stacking !== undefined) body.append('allows_stacking', payload.allows_stacking ? '1' : '0');
  if (payload.accepts_vendor_proposals !== undefined) body.append('accepts_vendor_proposals', payload.accepts_vendor_proposals ? '1' : '0');

  appendLocaleMap(body, 'name', payload.name);
  appendLocaleMap(body, 'description', payload.description);
  appendLocaleMap(body, 'slug', payload.slug);

  if (payload.starts_at !== undefined) {
    body.append('starts_at', payload.starts_at ?? '');
  }
  if (payload.ends_at !== undefined) {
    body.append('ends_at', payload.ends_at ?? '');
  }
  if (payload.image) {
    body.append('image', payload.image);
  }

  return body;
}

/**
 * Translations go over the wire locale-first — `en[name]` — the shape
 * `StoreFlashSaleRequest` validates and the one astrotomic stores. The
 * attribute-first spelling this used to send (`name[en]`) is the shape the
 * request rules once asked for, which the model could never persist.
 */
function appendLocaleMap(
  body: FormData,
  field: string,
  values: Partial<Record<string, string | null>> | undefined,
): void {
  if (!values) {
    return;
  }
  for (const [locale, value] of Object.entries(values)) {
    if (value !== undefined) {
      body.append(`${locale}[${field}]`, value ?? '');
    }
  }
}

function imageError(message: string): ApiError {
  return { statusCode: 422, message, errors: { image: [message] } };
}
