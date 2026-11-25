import { withEntityDetails } from '@shared/components/entity-select/entity-select-options.service';
import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable, expand, reduce } from 'rxjs';
export interface ProductImportProgress {
  id: number;
  status: string;
  total_rows: number;
  processed_rows: number;
  error_count: number;
  errors: { row_number: number; field: string | null; message: string }[];
  error_details_limited_to: number;
}
import {
  ProductReviewCommand,
  ProductReviewDecision,
  ProductReviewEvent,
  ProductReviewState,
} from '../models/product-review.model';

import { ApiClient } from '@core/api/api-client.service';
import { isFormData, toRequestBody } from '@core/api/request-body.util';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { Paginated } from '@core/models/paginated.model';
import { Product, ProductCreatePayload, ProductUpdatePayload } from '@domain/models/product.model';
import {
  GenerateVariantsPayload,
  ProductImage,
  ProductVariant,
  ReorderImagesPayload,
  UpdateVariantPayload,
} from '@domain/models/product-variant.model';
import { ProductDropdownQuery, ProductListQuery } from '../models/product-filters.model';
import {
  productDropdownParams,
  productExportParams,
  productListParams,
} from './product-query.util';

export interface ProductWriteOptions {
  context?: HttpContext;
}

export type ProductPreview = Pick<Product, 'id' | 'name' | 'slug' | 'image_url'>;

/**
 * `Modules/Product/routes/tenant-api.php` — the store's own catalog, on the
 * module-prefixed path `product/products` (a bare `products` path 404s).
 *
 * This is the one feature where the tenant surface is **much larger** than the
 * platform-admin one, which has only the five CRUD routes. Here a store also
 * gets:
 *
 * ```php
 * GET    product/products/list-dropdown                   listDropdown
 * GET    product/products/export                          export      (streams a file)
 * POST   product/products/import                          import
 * POST   product/products/{id}/publish                    publish
 * POST   product/products/{id}/unpublish                  unpublish
 * GET    product/products/{id}/variants                   variants.index
 * POST   product/products/{id}/variants/generate          variants.generate
 * PUT    product/products/{id}/variants/{variantId}       variants.update
 * DELETE product/products/{id}/variants/{variantId}       variants.destroy
 * POST   product/products/{id}/images                     images.upload
 * PUT    product/products/{id}/images/reorder             images.reorder
 * DELETE product/products/{id}/images/{imageId}           images.delete
 * ```
 *
 * **Export is synchronous**, not the queued-job flavour: `GET .../export`
 * streams the file straight back, so there is no job id to poll and no download
 * step. **Import is dispatch-only** — it returns a result but there is no
 * validate-preview route and no status route on this guard.
 *
 * Update is PUT-only (JSON). There is no `POST` + `_method=PUT` spoof route, so
 * a product's own image cannot ride on the update; product imagery goes through
 * the dedicated image endpoints below.
 */
@Injectable({ providedIn: 'root' })
export class ProductsApiService extends CrudApiService<Product, number, Product> {
  readonly pickerSource = withEntityDetails(
    (query) => this.dropdown(query),
    (id, context) => this.show(id, { context }),
  );

  /** No `toggle-is-active` route: publishing is the lifecycle here. */
  override readonly toggleActive = undefined as never;
  /** Export streams synchronously — there is no job to start, poll or download. */
  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  /** Import has no validate-preview or status route on this guard. */
  override readonly startImportValidation = undefined as never;
  override readonly importValidationStatus = undefined as never;

  constructor() {
    super(inject(ApiClient), 'product/products');
  }

  listRecords(query: ProductListQuery = {}): Observable<Paginated<Product> | undefined> {
    return this.list(productListParams(query));
  }

  /** `{ id, name }` pairs for a product picker; accepts `search`, `status`, `type`. */
  dropdown(query: ProductDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>(`${this.resourcePath}/list-dropdown`, {
      params: toQueryParams(productDropdownParams(query)),
    });
  }

  previewProducts(productIds: readonly number[]): Observable<readonly ProductPreview[] | undefined> {
    return this.api.get<readonly ProductPreview[]>(`${this.resourcePath}/list-dropdown`, {
      params: toQueryParams({ 'productIds[]': productIds }),
    });
  }

  createRecord(
    payload: ProductCreatePayload,
    options: ProductWriteOptions = {},
  ): Observable<Product | undefined> {
    // An `image`/`images[]` payload switches the whole write to multipart.
    return this.api.post<Product>(this.resourcePath, toRequestBody(payload), options);
  }

  updateRecord(
    id: number,
    payload: ProductUpdatePayload,
    options: ProductWriteOptions = {},
  ): Observable<Product | undefined> {
    // Files make the body multipart; PHP leaves $_FILES empty on a real PUT,
    // so the multipart branch spoofs the verb with POST + _method=PUT.
    const body = toRequestBody(payload);
    return isFormData(body)
      ? this.updateMultipart(id, body, options)
      : this.api.put<Product>(`${this.resourcePath}/${id}`, body, options);
  }

  // ------------------------------------------------------------------
  // Publication has its own permission and a revision-bound review command.
  // ------------------------------------------------------------------

  reviewState(id: number): Observable<ProductReviewState | undefined> {
    return this.api.get<ProductReviewState>(`${this.resourcePath}/${id}/review`);
  }

  reviewEvents(
    id: number,
    before: number,
  ): Observable<{ items: ProductReviewEvent[]; next_before_id: number | null } | undefined> {
    return this.api.get<{ items: ProductReviewEvent[]; next_before_id: number | null }>(
      `${this.resourcePath}/${id}/review/events`,
      { params: toQueryParams({ before_id: before }) },
    );
  }

  reviewCommand(
    id: number,
    decision: ProductReviewDecision,
    command: ProductReviewCommand,
  ): Observable<ProductReviewState | undefined> {
    return this.api.post<ProductReviewState>(`${this.resourcePath}/${id}/${decision}`, command);
  }

  publish(id: number, command: ProductReviewCommand): Observable<ProductReviewState | undefined> {
    return this.reviewCommand(id, 'publish', command);
  }

  unpublish(id: number): Observable<ProductReviewState | undefined> {
    return this.api.post<ProductReviewState>(`${this.resourcePath}/${id}/unpublish`);
  }

  /**
   * Streams the current filter set as a file.
   *
   * Paging is dropped: an export of "page 2" is never what the operator means.
   * The export filter whitelist is narrower than the list's — no `categoryId`,
   * no `isFeatured` — so those two are not sent.
   */
  exportFile(query: ProductListQuery = {}): Observable<Blob> {
    return this.api.getBlob(`${this.resourcePath}/export`, {
      params: toQueryParams(productExportParams(query)),
    });
  }

  exportSelection(ids: readonly number[]): Observable<Blob> {
    return this.api.getBlob(`${this.resourcePath}/export`, {
      params: toQueryParams({ 'product_ids[]': ids }),
    });
  }

  /** `file` must be `.xlsx`, `.xls` or `.csv`; the backend validates the mime. */
  import(file: File): Observable<{ import_id: number } | undefined> {
    const body = new FormData();
    body.append('file', file);
    return this.api.post<{ import_id: number }>(`${this.resourcePath}/import`, body);
  }

  importProgress(id: number): Observable<ProductImportProgress | undefined> {
    return this.api.get<ProductImportProgress>(`${this.resourcePath}/imports/${id}`);
  }

  // ------------------------------------------------------------------
  // Variants — nested under the product, all gated on the product's own keys
  // ------------------------------------------------------------------

  variants(productId: number): Observable<ProductVariant[] | undefined> {
    const path = `${this.resourcePath}/${productId}/variants`;
    const page = (number: number) => this.api.get<Paginated<ProductVariant>>(path, {
      params: toQueryParams({ page: number, per_page: 100 }),
    });

    return page(1).pipe(
      expand((result) => result && result.pagination.current_page < result.pagination.last_page
        ? page(result.pagination.current_page + 1)
        : EMPTY),
      reduce((variants, result) => variants.concat(result?.items ?? []), [] as ProductVariant[]),
    );
  }

  /**
   * Builds the cartesian product of the supplied attribute-value matrix.
   *
   * Each inner array is one attribute's chosen values, and every id must belong
   * to an attribute owned by the acting store — `GenerateVariantsRequest`
   * scopes the `exists` rule to the tenant, so another store's value is a 422
   * rather than a silent cross-tenant read.
   */
  generateVariants(
    productId: number,
    payload: GenerateVariantsPayload,
  ): Observable<ProductVariant[] | undefined> {
    return this.api.post<ProductVariant[]>(
      `${this.resourcePath}/${productId}/variants/generate`,
      payload,
    );
  }

  updateVariant(
    productId: number,
    variantId: number,
    payload: UpdateVariantPayload,
    options: ProductWriteOptions = {},
  ): Observable<ProductVariant | undefined> {
    return this.api.put<ProductVariant>(
      `${this.resourcePath}/${productId}/variants/${variantId}`,
      payload,
      options,
    );
  }

  destroyVariant(productId: number, variantId: number): Observable<void | undefined> {
    return this.api.delete<void>(`${this.resourcePath}/${productId}/variants/${variantId}`);
  }

  // ------------------------------------------------------------------
  // Images
  // ------------------------------------------------------------------

  /**
   * Uploads one image directly as multipart.
   *
   * Note this does **not** use the presigned-upload flow: the controller takes
   * the file itself (`$request->file('file')`) and answers 201 with the new
   * `{ id, url }`.
   */
  uploadImage(
    productId: number,
    file: File,
    altText?: string,
  ): Observable<ProductImage | undefined> {
    const body = new FormData();
    body.append('file', file);
    if (altText) {
      body.append('alt_text', altText);
    }
    return this.api.post<ProductImage>(`${this.resourcePath}/${productId}/images`, body);
  }

  /** Replace-all ordering: the payload is the complete id list, in order. */
  reorderImages(
    productId: number,
    payload: ReorderImagesPayload,
  ): Observable<ProductImage[] | undefined> {
    return this.api.put<ProductImage[]>(
      `${this.resourcePath}/${productId}/images/reorder`,
      payload,
    );
  }

  deleteImage(productId: number, imageId: number): Observable<void | undefined> {
    return this.api.delete<void>(`${this.resourcePath}/${productId}/images/${imageId}`);
  }
}
