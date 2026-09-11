import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Shipping/config/tenant_acl.php` — sixteen keys across four
 * resources, verified against each controller's middleware.
 *
 * Three things are worth stating rather than rediscovering:
 *
 * - **Zones, methods and rates use the ordinary four-key CRUD set**, with
 *   `show` covering both index and show, as everywhere else on this surface.
 * - **Shipments do not.** There is no `shipments.create` or
 *   `shipments.destroy` — a shipment is raised by the order flow and never
 *   deleted — and the two append operations carry **their own keys**:
 *   `shipments.tracking` and `shipments.events`. So a role can record a carrier
 *   reference without being able to change the shipment's status, and vice
 *   versa.
 * - **Two list routes are gated by nothing at all.**
 *   `GET shipping/zones/{zone}/methods` (`listForZone`) and
 *   `GET shipping/methods/{method}/rates` (`listForMethod`) appear in no
 *   `only()` list, so they are authenticated but ungated. This dashboard does
 *   not reach for them: the flat indexes accept `shippingZoneId` and
 *   `shippingMethodId` and *are* gated, which keeps what the screen shows
 *   aligned with what the role is granted.
 */
export const SHIPPING_ZONE_PERMISSIONS = {
  show: 'shipping-zones.show',
  create: 'shipping-zones.create',
  update: 'shipping-zones.update',
  destroy: 'shipping-zones.destroy',
} as const satisfies Record<string, PermissionKey>;

export const SHIPPING_METHOD_PERMISSIONS = {
  show: 'shipping-methods.show',
  create: 'shipping-methods.create',
  update: 'shipping-methods.update',
  destroy: 'shipping-methods.destroy',
} as const satisfies Record<string, PermissionKey>;

export const SHIPPING_RATE_PERMISSIONS = {
  show: 'shipping-rates.show',
  create: 'shipping-rates.create',
  update: 'shipping-rates.update',
  destroy: 'shipping-rates.destroy',
} as const satisfies Record<string, PermissionKey>;

/**
 * No `create` or `destroy` key exists, so none is named here. `update` gates
 * the status and carrier fields; the two append actions are separate grants.
 */
export const SHIPMENT_PERMISSIONS = {
  show: 'shipments.show',
  update: 'shipments.update',
  /** Recording a carrier reference, separate from `update`. */
  tracking: 'shipments.tracking',
  /** Appending to the timeline, separate from `update`. */
  events: 'shipments.events',
} as const satisfies Record<string, PermissionKey>;
