import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Pricing/config/tenant_acl.php` — the ordinary four.
 *
 * There is no toggle key because there is no toggle route, and no export key
 * because there is no export route. The index accepts an `active` filter all
 * the same; see the payload model for why that is stranger than it looks.
 */
export const PRODUCT_PRICE_PERMISSIONS = {
  show: 'pricing.product-prices.show',
  create: 'pricing.product-prices.create',
  update: 'pricing.product-prices.update',
  destroy: 'pricing.product-prices.destroy',
} as const satisfies Record<string, PermissionKey>;
