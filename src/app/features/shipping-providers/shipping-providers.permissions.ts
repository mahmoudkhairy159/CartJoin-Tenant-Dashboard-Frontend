import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/ShippingProvider/config/tenant_acl.php` — ten keys, verified against
 * each controller's middleware.
 *
 * The one that does not read the way its name suggests:
 * **`shipping-providers.enable` gates three actions**, not one —
 * `enable`, `activate` *and* `deactivate`. Turning a provider off is the same
 * grant as turning it on, which is why there is no separate `update` key here.
 * Permission keys are opaque and never parsed (hard rule 7); this is a good
 * reminder of why reading intent out of a key's spelling goes wrong.
 *
 * There is no `shipping-providers.create`: a provider is a platform record, and
 * what a store creates is the binding, through `enable`.
 */
export const SHIPPING_PROVIDER_PERMISSIONS = {
  show: 'shipping-providers.show',
  /** Enable, **activate and deactivate** — one grant covers all three. */
  enable: 'shipping-providers.enable',
  credentials: 'shipping-providers.credentials',
  vendorLabels: 'shipping-providers.vendor-labels',
  reconcileCod: 'shipping-providers.reconcile-cod',
  /** Detaches the binding; the platform provider itself is untouched. */
  destroy: 'shipping-providers.destroy',
} as const satisfies Record<string, PermissionKey>;

/** Quotes are recorded and discarded; there is no update route and no key. */
export const SHIPPING_RATE_QUOTE_PERMISSIONS = {
  show: 'shipping-rate-quotes.show',
  create: 'shipping-rate-quotes.create',
  destroy: 'shipping-rate-quotes.destroy',
} as const satisfies Record<string, PermissionKey>;

/**
 * Labels hang off a shipment rather than owning a route of their own, so these
 * gate a tab rather than a page. Note `shipping-labels.show` gates only the
 * index — there is no per-label show route.
 */
export const SHIPMENT_LABEL_PERMISSIONS = {
  show: 'shipping-labels.show',
  create: 'shipping-labels.create',
  destroy: 'shipping-labels.destroy',
} as const satisfies Record<string, PermissionKey>;
