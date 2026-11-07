import { ProductPriceType } from '@domain/enums/product-price-type';

/**
 * `ProductPriceResource` — one price rule for one variant.
 *
 * A variant can carry several: a regular price, a wholesale price above some
 * quantity, a member price. Which one applies is resolved server-side at
 * checkout; nothing here computes it.
 *
 * ⚠️ **The enum arrives as two flat fields**, `type` and `type_label`, not as
 * the `{ value, label }` object the inventory resources use. Three shapes for
 * the same idea now exist on this surface; each model says which one it gets.
 */
export interface ProductPrice {
  id: number;
  variant_id: number;
  tenant_id: number;
  /**
   * Always null on this guard. The tenant index filters on `vendor_id IS NULL`,
   * so a vendor's own price rules are never returned here.
   */
  vendor_id: number | null;
  type: ProductPriceType | null;
  /** Resolved server-side in the request's locale. */
  type_label: string | null;
  /** A decimal string, the usual money shape. Never parse it to sum it. */
  price: string;
  /** The rule applies from this quantity upward. */
  min_quantity: number;
  start_at: string | null;
  end_at: string | null;
  is_active: boolean;
  /** Loaded on index and show. Just the id and SKU, nothing more. */
  variant?: { id: number | null; sku: string | null; product_id?: number | null };
  created_at: string | null;
  updated_at: string | null;
}

/**
 * `StoreProductPriceRequest` / `UpdateProductPriceRequest`.
 *
 * ⚠️ **`is_active` cannot be set.** Neither request accepts it and there is no
 * toggle route, yet `active` is a filter on the index. So a price can be
 * filtered by a state the dashboard has no way to change. The form does not
 * render a control it cannot honour.
 *
 * `price` goes out as a string to match the `decimal:0,2` rule and to avoid a
 * float ever touching money.
 */
export interface ProductPricePayload {
  variant_id?: number;
  type?: ProductPriceType;
  price?: string;
  min_quantity?: number;
  start_at?: string | null;
  end_at?: string | null;
}
