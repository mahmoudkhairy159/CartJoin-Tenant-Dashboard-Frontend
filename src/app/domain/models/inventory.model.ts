import { InventoryAdjustmentStatus } from '@domain/enums/inventory-adjustment-status';
import { InventoryLocationType } from '@domain/enums/inventory-location-type';
import { InventoryMovementType } from '@domain/enums/inventory-movement-type';

/**
 * Stock: where it sits, how much of it there is, and every reason it moved.
 *
 * All four resources live in `Modules/Inventory`. The platform-admin surface has
 * only the balance index, so locations, adjustments and movements have no
 * counterpart to port and are written from the backend alone.
 *
 * **No money anywhere in this file.** Quantities are plain integers and must
 * never be run through the currency pipe.
 */

/**
 * An enum the API sends as an object rather than a scalar.
 *
 * Three of the four inventory resources do this: `type` on a location, `status`
 * on an adjustment, `type` on a movement. The `label` is already resolved
 * server-side in the request's locale, so a list can render it directly. The
 * `value` is what a filter sends back.
 */
export interface EnumRef<TValue extends number> {
  value: TValue;
  label: string;
}

// ---------------------------------------------------------------------------
// Locations
// ---------------------------------------------------------------------------

/**
 * A place stock can be. `InventoryLocationResource`.
 *
 * `tenant_branch_id` links a location to one of the store's own branches, and
 * the backend validates that the branch belongs to the acting store. It stays a
 * bare id: the resource embeds no branch object.
 */
export interface InventoryLocation {
  id: number;
  tenant_id: number;
  /** Unique **per store**, not globally. Another store may use the same code. */
  code: string;
  name: string | null;
  translations?: Record<string, { name?: string }>;
  type: EnumRef<InventoryLocationType>;
  tenant_branch_id: number | null;
  branch_name?: string | null;
  is_active: boolean;
  created_at: string | null;
  updated_at: string | null;
}

/**
 * `StoreInventoryLocationRequest` / `UpdateInventoryLocationRequest`.
 *
 * ⚠️ **The translatable field is shaped differently here.** Every other
 * translatable resource on this surface takes `en: { name }` / `ar: { name }`.
 * Inventory locations take `name: { en, ar }` — locale keys nested under the
 * field, not the other way round. Sending the usual shape is a 422.
 *
 * Arabic is optional; English is required on create.
 */
export interface InventoryLocationPayload {
  code?: string;
  name?: { en?: string; ar?: string | null };
  type?: InventoryLocationType;
  tenant_branch_id?: number | null;
  is_active?: 0 | 1;
}

// ---------------------------------------------------------------------------
// Balances
// ---------------------------------------------------------------------------

/**
 * How much of one variant sits at one location. `InventoryBalanceResource`.
 *
 * Read-only: nothing writes a balance directly. Stock changes by posting an
 * adjustment, which the backend applies.
 */
export interface InventoryBalance {
  id: number;
  /** Bare id: the resource embeds no variant object. */
  variant_id: number;
  /** Bare id, but a location list exists on this surface, so it can be resolved. */
  location_id: number;
  location_name?: string | null;
  product_id?: number | null;
  product_name?: string | null;
  variant_sku?: string | null;
  on_hand: number;
  reserved: number;
  /** Derived server-side as `on_hand - reserved`. Never recompute client-side. */
  available: number;
  low_stock_threshold: number | null;
  /** Server-side `(on_hand - reserved) <= low_stock_threshold`, only when a threshold is set. */
  is_low_stock: boolean;
  created_at: string | null;
  updated_at: string | null;
}

// ---------------------------------------------------------------------------
// Adjustments
// ---------------------------------------------------------------------------

/** One line of an adjustment. `InventoryAdjustmentItemResource`. */
export interface InventoryAdjustmentItem {
  id: number;
  variant_id: number;
  product_id?: number | null;
  product_name?: string | null;
  variant_sku?: string | null;
  /** What the balance was before this line was applied. */
  quantity_before: number;
  /** Signed. Negative writes stock off; zero is rejected. */
  quantity_change: number;
  quantity_after: number;
}

/**
 * A deliberate correction to stock. `InventoryAdjustmentResource`.
 *
 * There is no update and no delete route: an adjustment is a record of
 * something that happened, so a mistake is corrected by posting the opposite
 * adjustment rather than editing this one.
 */
export interface InventoryAdjustment {
  id: number;
  tenant_id: number;
  location_id: number;
  location_name?: string | null;
  reason: string;
  notes: string | null;
  status: EnumRef<InventoryAdjustmentStatus>;
  /** Loaded on both index and show. */
  items?: InventoryAdjustmentItem[];
  created_at: string | null;
  updated_at: string | null;
}

/**
 * `StoreInventoryAdjustmentRequest`.
 *
 * **No `location_id`.** The controller resolves the store's default location
 * itself, so there is nothing to pick and no picker is rendered.
 *
 * Every `variant_id` must belong to the acting store. The backend checks this
 * twice, once in the request rules and once in the controller, and answers 404
 * rather than 403 so a foreign variant is indistinguishable from a missing one.
 */
export interface InventoryAdjustmentPayload {
  reason: string;
  notes?: string | null;
  items: readonly { variant_id: number; quantity_change: number }[];
}

// ---------------------------------------------------------------------------
// Movements
// ---------------------------------------------------------------------------

/**
 * One stock movement. `InventoryMovementResource`.
 *
 * The log the store reads to answer "why is this number what it is". Index
 * only: no show, no write. Ordered newest-first server-side.
 *
 * `reference_type` is a PHP class name, e.g. an order or an adjustment. It is
 * shown as-is because no endpoint resolves it to a title.
 */
export interface InventoryMovement {
  id: number;
  tenant_id: number;
  variant_id: number;
  location_id: number;
  location_name?: string | null;
  product_id?: number | null;
  product_name?: string | null;
  variant_sku?: string | null;
  type: EnumRef<InventoryMovementType>;
  /** Signed, in the same units as a balance. */
  quantity: number;
  reason: string | null;
  reference_type: string | null;
  reference_id: number | null;
  created_at: string | null;
}
