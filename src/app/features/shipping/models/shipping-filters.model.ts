import { ShipmentStatus, ShipmentStatusValues } from '@domain/enums/shipment-status';
import { ShippingMethodType, ShippingMethodTypeValues } from '@domain/enums/shipping-method-type';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * Each of the four shipping controllers hands its index a **hand-written
 * whitelist**, so unlike orders the filter class is not the whole story — a
 * method the filter implements but the controller omits never runs.
 *
 * Verified pairs (controller whitelist ∩ filter methods):
 *
 * | Resource  | Reachable filters                                       |
 * |-----------|---------------------------------------------------------|
 * | zones     | `search, isActive, dateRange`                            |
 * | methods   | `search, type, shippingZoneId, isActive, dateRange`       |
 * | rates     | `search, shippingMethodId, isFree, amountRange, dateRange`|
 * | shipments | `search, status, orderId, dateRange`                      |
 *
 * `ShipmentFilter::vendorId` exists but is **not** whitelisted, so a
 * marketplace store cannot narrow shipments to one vendor from here.
 *
 * The two range filters are pairs with no shared control, so they are not
 * modelled — the same call the orders list makes. **Nothing is sortable** on
 * any of the four: every `listForTenant` paginates without reading `sortBy`.
 */

// ---------------------------------------------------------------------------
// Zones
// ---------------------------------------------------------------------------

export interface ShippingZoneFilters {
  isActive: 0 | 1;
}

export const SHIPPING_ZONE_FILTER_SPEC: FilterSpec<ShippingZoneFilters> = {
  isActive: zeroOrOneQueryValue,
};

export type ShippingZonePageQuery = ListQuery<ShippingZoneFilters>;

// ---------------------------------------------------------------------------
// Methods
// ---------------------------------------------------------------------------

export interface ShippingMethodFilters {
  type: ShippingMethodType;
  isActive: 0 | 1;
  /** Also the relationship-scope key for a zone's Methods tab. */
  shippingZoneId: number;
}

export const SHIPPING_METHOD_FILTER_SPEC: FilterSpec<ShippingMethodFilters> = {
  type: intEnumQueryValue(ShippingMethodTypeValues),
  isActive: zeroOrOneQueryValue,
  shippingZoneId: positiveIntegerQueryValue,
};

export type ShippingMethodPageQuery = ListQuery<ShippingMethodFilters>;

// ---------------------------------------------------------------------------
// Rates
// ---------------------------------------------------------------------------

export interface ShippingRateFilters {
  isFree: 0 | 1;
  /** Also the relationship-scope key for a method's Rates tab. */
  shippingMethodId: number;
}

export const SHIPPING_RATE_FILTER_SPEC: FilterSpec<ShippingRateFilters> = {
  isFree: zeroOrOneQueryValue,
  shippingMethodId: positiveIntegerQueryValue,
};

export type ShippingRatePageQuery = ListQuery<ShippingRateFilters>;

// ---------------------------------------------------------------------------
// Shipments
// ---------------------------------------------------------------------------

export interface ShipmentFilters {
  attentionOnly: 0 | 1;
  status: ShipmentStatus;
  /** Relationship-scope key; no toolbar control. */
  orderId: number;
}

export const SHIPMENT_FILTER_SPEC: FilterSpec<ShipmentFilters> = {
  attentionOnly: zeroOrOneQueryValue,
  status: intEnumQueryValue(ShipmentStatusValues),
  orderId: positiveIntegerQueryValue,
};

export type ShipmentPageQuery = ListQuery<ShipmentFilters>;
