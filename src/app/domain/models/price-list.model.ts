export enum PriceListAudience {
  TenantWide = 1,
  CustomerGroup = 2,
}

export type PriceListEffectiveState = 'review_required' | 'disabled' | 'scheduled' | 'live' | 'expired';

export interface PriceList {
  id: number;
  tenant_id: number;
  /** Null means legacy eligibility needs review. */
  audience_type: PriceListAudience | null;
  user_group_id: number | null;
  user_group_name?: string | null;
  name: string;
  currency_id: number;
  currency_code?: string;
  is_active: boolean;
  effective_state: PriceListEffectiveState;
  priority: number;
  priority_selection_enabled: boolean;
  revision: number;
  versioned?: boolean;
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
  price: string | null;
  min_quantity: number;
}

export interface PriceListPayload {
  name?: string;
  currency_id?: number;
  user_group_id?: number | null;
  audience_type?: PriceListAudience;
  priority?: number;
  expected_revision?: number;
  is_active?: boolean;
  valid_from?: string | null;
  valid_to?: string | null;
}

export interface PriceListMutationResult {
  revision: number;
}

export interface PriceListItemWrite {
  variant_id: number;
  price: string;
  min_quantity?: number;
  create_only?: true;
}

export interface SyncPriceListItemsPayload {
  items: readonly PriceListItemWrite[];
  expected_revision: number;
}

export interface UserGroup {
  id: number;
  tenant_id: number;
  name: string;
  description: string | null;
  /** Legacy metadata. Membership is assigned manually. */
  is_default: boolean;
  archived_at?: string | null;
  /** Counted on both index and show. */
  member_count?: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface UserGroupPayload {
  name?: string;
  description?: string | null;
}

/**
 * What `GET /user-groups/{id}/members` returns.
 *
 * ⚠️ **Not wrapped in a resource.** The controller paginates
 * `$group->users()->select('users.id', 'users.name', 'users.email')` and hands
 * the paginator straight to the response, so these three columns are the whole
 * shape, including the current store eligibility and assignment source.
 */
export interface UserGroupMember {
  source?: 'automatic' | 'manual';
  id: number;
  name: string;
  email: string | null;
  eligible?: boolean;
}

export interface UserGroupHistoryEntry {
  id: number;
  event: string;
  actor_id: number | null;
  customer_ids: number[];
  created_at: string;
}

export interface CustomerSegmentCriteria {
  days: number;
  minimum_orders: number;
  minimum_net_spend: string | null;
}

export interface CustomerSegmentPreview {
  count: number;
  currency_code: string | null;
}

export interface CustomerSegmentVersion extends CustomerSegmentCriteria {
  revision: number;
  match_count: number | null;
  evaluated_at: string | null;
  evaluation_failed_at: string | null;
}
