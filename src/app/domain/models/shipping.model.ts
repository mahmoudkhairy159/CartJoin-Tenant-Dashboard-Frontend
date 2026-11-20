import { ShipmentStatus } from '@domain/enums/shipment-status';
import { ShippingMethodType } from '@domain/enums/shipping-method-type';

/**
 * Shipping — `Modules/Shipping`.
 *
 * The module is three nested configuration resources plus one operational one:
 *
 * ```
 * zone ──< method ──< rate            shipment ──< event
 * ```
 *
 * Two shapes of asymmetry run through the whole module and are worth stating
 * once rather than rediscovering per screen:
 *
 * - **Children are created through their parent, but read and written flat.**
 *   A method is created at `POST shipping/zones/{zone}/methods` and a rate at
 *   `POST shipping/methods/{method}/rates`, yet both are shown, updated and
 *   deleted at their own flat path. There is no route that moves a method to
 *   another zone or a rate to another method, so the parent is **immutable
 *   after creation** — the forms lock it rather than pretending otherwise.
 * - **Every mutation answers with a message, not the record.** Zone, method,
 *   rate and shipment writes all return `{ success, message }`; only
 *   `addEvent` returns the thing it created. Callers that need the saved row
 *   re-read it.
 *
 * Money and weights are `DECIMAL` columns serialised as **strings** and stay
 * strings here (hard rule 5).
 */

// ---------------------------------------------------------------------------
// Zones
// ---------------------------------------------------------------------------

/** The three geo levels a zone region may point at. */
export const SHIPPING_REGION_TYPES = ['country', 'state', 'city'] as const;

export type ShippingRegionType = (typeof SHIPPING_REGION_TYPES)[number];

/**
 * One geographic member of a zone.
 *
 * `regionable` is present only when the backend eager-loaded the country,
 * state or city, and its `name` falls back to the record's `code`. When it is
 * absent there is nothing to render but the id — geo has no detail page on
 * this surface, so it is a label either way.
 */
export interface ShippingZoneRegion {
  id: number;
  regionable_type: string;
  regionable_id: number;
  regionable?: { id: number; name: string | null } | null;
}

export interface ShippingZone {
  id: number;
  tenant_id: number;
  name: string;
  is_active: boolean;
  sort_order: number;
  /** Loaded on `show`; absent from the index. */
  regions?: readonly ShippingZoneRegion[];
  /** `withCount`, so present only where the query asked for it. */
  methods_count?: number;
  created_at: string | null;
  updated_at: string | null;
}

/** What a zone's region editor submits: the type and the geo record's id. */
export interface ShippingZoneRegionPayload {
  regionable_type: ShippingRegionType;
  regionable_id: number;
}

/**
 * `regions` is `sometimes` on both create and update. Sending it replaces the
 * whole set, so the form always sends the complete list once the operator has
 * touched it, and omits it entirely otherwise.
 */
export interface ShippingZonePayload {
  name?: string;
  is_active?: boolean;
  sort_order?: number;
  regions?: readonly ShippingZoneRegionPayload[];
}

// ---------------------------------------------------------------------------
// Methods
// ---------------------------------------------------------------------------

export interface ShippingMethodRateSummary {
  id: number;
  rate: string;
  is_free: boolean;
  min_order_amount: string | null;
  max_order_amount: string | null;
  min_weight: string | null;
  max_weight: string | null;
}

export interface ShippingMethod {
  id: number;
  tenant_id: number;
  shipping_zone_id: number;
  name: string;
  description: string | null;
  type: ShippingMethodType | null;
  /** Resolved in the request's locale by the backend enum. */
  type_label: string | null;
  is_active: boolean;
  sort_order: number;
  estimated_days: number | null;
  carrier: string | null;
  shipping_zone?: { id: number; name: string };
  rates?: readonly ShippingMethodRateSummary[];
  created_at: string | null;
  updated_at: string | null;
}

/** No `shipping_zone_id`: the zone is the create route's path segment. */
export interface ShippingMethodPayload {
  name?: string;
  description?: string | null;
  type?: ShippingMethodType;
  is_active?: boolean;
  sort_order?: number;
  estimated_days?: number | null;
  carrier?: string | null;
}

// ---------------------------------------------------------------------------
// Rates
// ---------------------------------------------------------------------------

export interface ShippingRate {
  priority?: number;
  id: number;
  tenant_id: number;
  shipping_method_id: number;
  min_order_amount: string | null;
  max_order_amount: string | null;
  min_weight: string | null;
  max_weight: string | null;
  rate: string;
  is_free: boolean;
  shipping_method?: { id: number; name: string; type: ShippingMethodType | null };
  created_at: string | null;
  updated_at: string | null;
}

/**
 * Bounds are all `nullable`, and an unset bound means "no limit on that side".
 * `rate` is required on create and `sometimes` on update; it is a decimal, so
 * it is carried as a string and never arithmetic'd.
 *
 * No `shipping_method_id`: the method is the create route's path segment.
 */
export interface ShippingRatePayload {
  priority?: number;
  min_order_amount?: string | null;
  max_order_amount?: string | null;
  min_weight?: string | null;
  max_weight?: string | null;
  rate?: string;
  is_free?: boolean;
}

// ---------------------------------------------------------------------------
// Shipments
// ---------------------------------------------------------------------------

export interface ShipmentEvent {
  is_verified?: boolean;
  is_test?: boolean;
  id: number;
  shipment_id: number;
  tenant_id: number;
  status: ShipmentStatus | null;
  status_label: string | null;
  description: string | null;
  location: string | null;
  occurred_at: string | null;
  created_at: string | null;
}

export type ShipmentDeliveryExceptionAction = 'report_attempt' | 'acknowledge' | 'record_retry'
  | 'assign_review' | 'resolve_review';

export interface ShipmentDeliveryException {
  id: number;
  state: string;
  attempt_count: number;
  occurred_at: string;
  acknowledged_at?: string | null;
  reason_code?: string | null;
  carrier_state?: number | null;
  follow_up_at?: string | null;
  assigned_to_id?: number | null;
}

export interface Shipment {
  verified_status?: ShipmentStatus | null;
  verified_status_at?: string | null;
  manual_status_options?: ShipmentStatus[];
  delivery_exception?: ShipmentDeliveryException | null;
  delivery_exception_actions?: ShipmentDeliveryExceptionAction[];
  is_voided?: number | boolean;
  id: number;
  tenant_id: number;
  order_id: number;
  vendor_id: number | null;
  status: ShipmentStatus | null;
  status_label: string | null;
  carrier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  shipping_method_id: number | null;
  shipped_at: string | null;
  delivered_at: string | null;
  order?: { id: number; order_number: string | null; status: unknown };
  shipping_method?: {
    id: number;
    name: string;
    type: ShippingMethodType | null;
    type_label: string | null;
  };
  vendor?: { id: number; name: string | null } | null;
  /** Loaded on `show`; absent from the index. */
  events?: readonly ShipmentEvent[];
  created_at: string | null;
  updated_at: string | null;
}

/**
 * A shipment is **created by the order flow**, never here — the tenant guard
 * exposes index, show, update, tracking and events and nothing else. So there
 * is no create payload, and `status` is the only lifecycle field this
 * dashboard can move.
 */
export interface ShipmentUpdatePayload {
  status?: ShipmentStatus;
  carrier?: string | null;
  tracking_number?: string | null;
  tracking_url?: string | null;
}

/** `POST /shipments/{id}/tracking` — the same three fields, without a status. */
export interface ShipmentTrackingPayload {
  carrier?: string | null;
  tracking_number?: string | null;
  tracking_url?: string | null;
}

/**
 * `POST /shipments/{id}/events` — appends to the timeline.
 *
 * Note that the backend validates `status` against the same enum as the
 * shipment itself but applies **no transition rule**: an event may report any
 * status, in any order. That is deliberate — a carrier feed is a log, not a
 * state machine — so the form offers every status rather than a filtered set.
 */
export interface ShipmentEventPayload {
  status: ShipmentStatus;
  description?: string | null;
  location?: string | null;
  occurred_at?: string | null;
}

/**
 * The statuses that mean the parcel is no longer moving.
 *
 * Used only to choose a chip colour and to decide whether the "add tracking"
 * prompt is still worth showing. It is **not** a permission or a guard: the
 * API accepts an update from any status to any other, and the server is the
 * only authority on what is allowed.
 */
export const TERMINAL_SHIPMENT_STATUSES: readonly ShipmentStatus[] = [
  ShipmentStatus.DELIVERED,
  ShipmentStatus.RETURNED,
];

export function isTerminalShipmentStatus(status: ShipmentStatus | null): boolean {
  return status !== null && TERMINAL_SHIPMENT_STATUSES.includes(status);
}
