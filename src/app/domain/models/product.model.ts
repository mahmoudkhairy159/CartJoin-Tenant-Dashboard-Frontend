import type { ImageSource } from '@cartjoin/dashboard-core/image';
import { TranslationMap } from '@shared/utils/translations';
import { ProductStatus } from '@domain/enums/product-status';
import { ProductType } from '@domain/enums/product-type';
import { WeightUnit } from '@domain/enums/weight-unit';
import { ProductImage, ProductVariant } from './product-variant.model';

/**
 * `ProductTranslation` fields — `Modules/Product/App/Models/Product.php`
 * The tenant form leaves slug generation to the API.
 */
export interface ProductTranslationFields {
  name: string | null;
  slug: string | null;
  description: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
}

export type ProductTranslations = TranslationMap<ProductTranslationFields>;

export interface ProductTenantSummary {
  id: number;
  name: string;
  code: string;
}

/** The vendor and its association with the current tenant, when present. */
export interface ProductVendorSummary {
  id: number;
  name?: string | null;
  tenant_vendor_id?: number | null;
}

export interface ProductBrandSummary {
  id: number;
  name: string;
}

/**
 * One row shape for list **and** detail — both resolve to `ProductResource`.
 * The vendor summary is loaded on show.
 * `is_featured` arrives as a JSON boolean — the one 0|1 column re-cast by the
 * resource. `categories` is a complete show-only summary collection.
 */
export interface Product {
  id: number;
  tenant_id: number;
  vendor_id: number | null;
  brand_id: number | null;
  type: ProductType;
  type_label?: string;
  status: ProductStatus;
  status_label?: string;
  sku: string | null;
  slug: string | null;
  image_url: string | null;
  image_variants?: readonly ImageSource[];
  /** Boolean, NOT 0|1 — re-cast by the resource. */
  is_featured: boolean;
  weight_unit?: WeightUnit | null;
  published_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  /** Active-locale translated name (Astrotomic accessor). */
  name?: string | null;
  tenant?: ProductTenantSummary;
  vendor?: ProductVendorSummary | null;
  brand?: ProductBrandSummary;
  /** Complete set on index and show; `primary` mirrors the pivot flag. */
  categories?: ProductCategorySummary[];
  /**
   * Eager-loaded by `GET product/products/{id}` on this guard only — the
   * platform-admin show does not load them. There is no images index route, so
   * this is the only place the set arrives.
   */
  images?: ProductImage[];
  /** Eager-loaded alongside images on the tenant show. */
  variants?: ProductVariant[];
  translations?: ProductTranslations;
}

export interface ProductCategorySummary {
  id: number;
  name: string | null;
  primary: boolean;
  pivot?: { is_primary: boolean | number };
}

/**
 * Per-locale writable fields.
 *
 * `StoreProductRequest` accepts six per locale; the platform-admin surface
 * models only the first three because its own request is narrower.
 */
export interface ProductLocalePayload {
  name: string;
  slug?: string | null;
  description?: string | null;
  short_description?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
}

/**
 * `StoreProductRequest` / `UpdateProductRequest`.
 *
 * **No `tenant_id`** — the rules do not accept it and the controller derives the
 * acting store. `type` is the only required scalar.
 *
 * Much wider than the platform-admin payload, which writes name, slug,
 * description, sku, type, status and categories and nothing else. A store also
 * sets its own brand, physical dimensions, tax class, ordering, featured flag
 * and publication date:
 *
 * - `brand_id` and every `categories.*` id are validated with an `exists` rule
 *   **scoped to the acting store**, so another store's brand is a 422 rather
 *   than a silent cross-tenant link.
 * - `is_featured` accepts `0|1|true|false`.
 * - `image` is a file, which makes the request multipart. Note there is no
 *   `_method=PUT` spoof route, so an image cannot ride along on an update —
 *   product imagery goes through the dedicated image endpoints instead.
 */
export interface ProductCreatePayload {
  type?: ProductType;
  status?: ProductStatus;
  sku?: string | null;
  slug?: string | null;
  brand_id?: number | null;
  /**
   * Category ids; the first becomes the primary category. Omitted on update
   * leaves the pivot alone; an empty array clears it.
   */
  categories?: number[];
  /**
   * Direct multipart uploads, not presigned-S3 keys: `image` replaces the
   * cover column, `images[]` appends gallery rows — both handled server-side
   * by ProductService/ProductMediaInputHandler on store and update.
   */
  image?: File | null;
  images?: File[];
  weight?: number | null;
  weight_unit?: WeightUnit;
  width?: number | null;
  height?: number | null;
  depth?: number | null;
  dimension_unit?: string | null;
  tax_class_id?: number | null;
  sort_order?: number | null;
  is_featured?: 0 | 1;
  published_at?: string | null;
  en: ProductLocalePayload;
  ar: ProductLocalePayload;
}

/** Update takes the same shape; neither verb accepts a tenant. */
export type ProductUpdatePayload = ProductCreatePayload;
