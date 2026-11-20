import type { ImageSource } from '@cartjoin/dashboard-core/image';
/**
 * Product variants and images — the part of the catalog only a store manages.
 *
 * The platform-admin surface has neither: `Modules/Product/routes/admin-api.php`
 * registers the five CRUD routes and nothing else, so none of these types have a
 * counterpart to port from.
 */

/** One attribute value a variant is defined by, as embedded on the variant. */
export interface VariantAttributeValue {
  id: number;
  label: string | null;
  value: string | null;
  color_hex: string | null;
  /** Only present when the attribute relation was loaded. */
  attribute?: { id: number | null; name: string | null };
}

/**
 * One variant of a product.
 *
 * ⚠️ **Money arrives as a `number` here, not a string.**
 * `ProductVariantResource` casts every price with `(float)`, unlike the rest of
 * the API where a `DECIMAL(10,2)` is serialized as a string. That is the
 * backend's choice, not ours; the application's "money is a string" rule holds
 * everywhere it applies, and this resource is the documented exception.
 *
 * The practical consequence is a float's rounding: do not sum these to produce a
 * figure the operator will act on. For display, render the value as received.
 */
export interface ProductVariant {
  id: number;
  product_id: number;
  tenant_id: number;
  sku: string | null;
  name: string | null;
  description: string | null;
  translations?: Record<string, { name?: string; description?: string }>;
  price: number;
  compare_at_price: number | null;
  cost_price: number | null;
  weight: number | null;
  image_id: number | null;
  is_active: boolean;
  sort_order: number | null;
  created_at: string | null;
  updated_at: string | null;
  image?: { id: number; url: string } | null;
  attribute_values?: VariantAttributeValue[];
}

/**
 * `GenerateVariantsRequest` — one inner array per attribute, holding the chosen
 * `attribute_values.id`s. The backend builds the cartesian product.
 *
 * Every id must belong to an attribute owned by the acting store; the `exists`
 * rule is tenant-scoped, so another store's value is a 422.
 */
export interface GenerateVariantsPayload {
  matrix: number[][];
}

/**
 * `UpdateVariantRequest`. Every field is optional — this is a partial update —
 * and the per-locale name and description mirror the product's own shape.
 *
 * Prices go **out** as numbers to match the `numeric` rules, which is the same
 * shape they come back in.
 */
export interface UpdateVariantPayload {
  en?: { name?: string | null; description?: string | null };
  ar?: { name?: string | null; description?: string | null };
  sku?: string | null;
  price?: number;
  compare_at_price?: number | null;
  cost_price?: number | null;
  weight?: number | null;
  image_id?: number | null;
  is_active?: 0 | 1;
  sort_order?: number | null;
  /** Replaces the variant's defining values outright. */
  attributeValues?: number[];
}

/** What `POST .../images` answers with: the new row, nothing more. */
export interface ProductImage {
  id: number;
  url: string;
  image_variants?: readonly ImageSource[];
  alt_text?: string | null;
  sort_order?: number | null;
}

/**
 * `PUT .../images/reorder` — `ids` is the **complete** list in the order wanted,
 * not a pair of positions to swap. An id left out is an id whose position is
 * undefined afterwards, so always send every image.
 */
export interface ReorderImagesPayload {
  ids: number[];
}
