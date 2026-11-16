/**
 * Negotiated pricing: a named list of prices, optionally aimed at one group of
 * customers. `Modules/PriceList`.
 *
 * A list with no `user_group_id` is tenant-wide. With one, it applies only to
 * members of that group.
 */
export interface PriceList {
  id: number;
  tenant_id: number;
  /** Null means the list applies to everyone. */
  user_group_id: number | null;
  user_group_name?: string | null;
  name: string;
  currency_id: number;
  /** Only present when the currency relation was loaded, which is show only. */
  currency_code?: string;
  is_active: boolean;
  valid_from: string | null;
  valid_to: string | null;
  /** Loaded on show. */
  items?: PriceListItem[];
  /** Counted on index. */
  items_count?: number;
  created_at: string | null;
  updated_at: string | null;
}

/**
 * One line of a price list. `PriceListItemResource` is deliberately thin — no
 * variant object, no SKU, just the id.
 *
 * `price` is whatever the column holds, which is a decimal string. It is
 * rendered as received.
 */
export interface PriceListItem {
  id: number;
  price_list_id: number;
  variant_id: number;
  product_id?: number | null;
  product_name?: string | null;
  variant_sku?: string | null;
  variant_name?: string | null;
  price: string;
  min_quantity: number;
}

export interface PriceListPayload {
  name?: string;
  currency_id?: number;
  /** Null clears the group and makes the list tenant-wide. */
  user_group_id?: number | null;
  is_active?: boolean;
  valid_from?: string | null;
  valid_to?: string | null;
}

/**
 * `SyncItemsRequest` — **the whole set**, not a patch.
 *
 * `syncItems` replaces the list's items with what is sent, so an item left out
 * is an item removed. `min_quantity` is optional and defaults to 1 server-side.
 */
export interface SyncPriceListItemsPayload {
  items: readonly { variant_id: number; price: string; min_quantity?: number }[];
}

/**
 * A named set of customers. `UserGroupResource`.
 *
 * `is_default` marks the group new customers land in. The backend does not say
 * anywhere that it is exclusive, so the form does not claim it is.
 */
export interface UserGroup {
  id: number;
  tenant_id: number;
  name: string;
  description: string | null;
  is_default: boolean;
  /** Counted on both index and show. */
  member_count?: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface UserGroupPayload {
  name?: string;
  description?: string | null;
  is_default?: boolean;
}

/**
 * What `GET /user-groups/{id}/members` returns.
 *
 * ⚠️ **Not wrapped in a resource.** The controller paginates
 * `$group->users()->select('users.id', 'users.name', 'users.email')` and hands
 * the paginator straight to the response, so these three columns are the whole
 * shape — no avatar, no status, nothing a user resource would add.
 */
export interface UserGroupMember {
  id: number;
  name: string;
  email: string;
}
