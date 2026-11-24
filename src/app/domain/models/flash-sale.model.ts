import { FlashSaleStatus } from '@domain/enums/flash-sale-status';
import { TranslationMap } from '@shared/utils/translations';

/**
 * Flash sales — `Modules/FlashSale`.
 *
 * Four things about this module differ from its neighbours:
 *
 * - **Translatables nest the locale under the field** (`name: { en, ar }`),
 *   like inventory locations and unlike almost everything else on this surface,
 *   which nests the field under the locale (`en: { name }`). Sending the other
 *   shape is a 422.
 * - **Status is never a write field.** `StoreFlashSaleRequest` and
 *   `UpdateFlashSaleRequest` do not accept it at all; the three lifecycle
 *   routes own it, and each carries **its own permission key** — unlike
 *   promotions, where activation rides on `update`.
 * - **The image is a real multipart upload** (`image|mimes:jpeg,png,jpg,webp|
 *   max:5000`), not a presigned S3 handoff.
 * - **A flash-sale product is addressed by `variant_id`**, not by its own row
 *   id: `DELETE /flash-sales/{id}/products/{variantId}`.
 */

export interface FlashSaleTranslationFields {
  name: string | null;
  description: string | null;
  slug: string | null;
}

export type FlashSaleTranslations = TranslationMap<FlashSaleTranslationFields>;

export interface FlashSale {
  id: number;
  tenant_id: number;
  /** Flattened to the request's locale by the resource. */
  name: string | null;
  slug: string | null;
  description: string | null;
  status: FlashSaleStatus;
  phase?: 'draft' | 'scheduled' | 'active' | 'ended' | 'cancelled' | 'archived';
  published_at?: string | null;
  allows_stacking?: boolean;
  accepts_vendor_proposals?: boolean;
  /** Resolved in the request's locale by the backend enum. */
  status_label: string | null;
  starts_at: string | null;
  ends_at: string | null;
  image_url: string | null;
  /** `withCount` on the index. */
  products_count?: number;
  created_at: string | null;
  updated_at: string | null;
  /** Present on the tenant resource; absent from the storefront one. */
  translations?: FlashSaleTranslations;
}

/**
 * One discounted variant inside a sale.
 *
 * `remaining_stock` is computed by the resource and is `null` when
 * `stock_limit` is — an unlimited line, not a sold-out one.
 */
export interface FlashSaleProduct {
  id: number;
  flash_sale_id: number;
  tenant_id: number;
  variant_id: number;
  product_id?: number | null;
  product_name?: string | null;
  variant_sku?: string | null;
  /** Decimal — a string end to end. */
  sale_price: string;
  stock_limit: number | null;
  sold_count: number;
  per_buyer_limit?: number | null;
  archived_at?: string | null;
  vendor_proposal_id?: number | null;
  held_count?: number;
  remaining_stock: number | null;
  is_active: boolean;
}

/** Locale maps keyed by field, which is this module's shape. */
export interface FlashSaleLocaleMap {
  en: string;
  ar: string;
}

/**
 * What create and update accept. **No `status`** — the lifecycle routes own it.
 *
 * `image` is a `File`, so a payload carrying one has to travel as multipart.
 */
export interface FlashSalePayload {
  name?: Partial<FlashSaleLocaleMap>;
  description?: Partial<Record<keyof FlashSaleLocaleMap, string | null>>;
  slug?: Partial<Record<keyof FlashSaleLocaleMap, string | null>>;
  starts_at?: string | null;
  ends_at?: string | null;
  image?: File;
  publish?: boolean;
  allows_stacking?: boolean;
  accepts_vendor_proposals?: boolean;
}

/** `StoreFlashSaleProductRequest`; `variant_id` is tenant-scoped server-side. */
export interface FlashSaleProductPayload {
  variant_id: number;
  sale_price: string;
  stock_limit?: number | null;
  is_active?: 0 | 1;
  per_buyer_limit?: number | null;
}

/** `image|mimes:jpeg,png,jpg,webp|max:5000` — kilobytes, so just under 5 MB. */
export const FLASH_SALE_IMAGE_EXTENSIONS = ['jpeg', 'jpg', 'png', 'webp'] as const;
export const FLASH_SALE_IMAGE_MAX_BYTES = 5000 * 1024;

/** Rejects an image before an upload is attempted; returns an i18n key. */
export function validateFlashSaleImage(file: File): string | null {
  if (file.size > FLASH_SALE_IMAGE_MAX_BYTES) {
    return 'flashSales.errors.imageTooLarge';
  }

  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  return (FLASH_SALE_IMAGE_EXTENSIONS as readonly string[]).includes(extension)
    ? null
    : 'flashSales.errors.imageUnsupported';
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

/**
 * The transitions `FlashSaleService` enforces under a row lock.
 *
 * Hints for which buttons to offer — the server re-checks every one, and an
 * invalid transition comes back as an error regardless of what this says.
 */
export function canActivateFlashSale(status: FlashSaleStatus | null): boolean {
  return status === FlashSaleStatus.DRAFT;
}

export function canEndFlashSale(status: FlashSaleStatus | null): boolean {
  return status === FlashSaleStatus.ACTIVE;
}

export function canCancelFlashSale(status: FlashSaleStatus | null): boolean {
  return status === FlashSaleStatus.DRAFT || status === FlashSaleStatus.ACTIVE;
}
