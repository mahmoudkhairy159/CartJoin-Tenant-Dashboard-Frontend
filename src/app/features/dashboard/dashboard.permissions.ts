import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Dashboard/config/tenant_acl.php` exposes exactly one key, and
 * `Tenant\DashboardController` applies it to the single route
 * (`tenantPermission:dashboard.show`).
 *
 * Every other key here is a **destination, not a dashboard grant**. The widgets
 * are read-only telemetry with no drill-down endpoint behind them, so each link
 * on the screen is an ordinary client-side route whose own `tenantPermission:`
 * middleware runs server-side. An operator holding `dashboard.show` alone must
 * never be offered a link that will 403, so each link is gated on its
 * destination key, never on `dashboard.show`.
 *
 * The destinations are declared ahead of the screens they point at, so the
 * phase that builds each screen only has to drop the route in.
 */
export const DASHBOARD_PERMISSIONS = {
  show: 'dashboard.show',
  /** `/orders` — `Modules/Order/config/tenant_acl.php`. */
  orders: 'orders.show',
  /** `/inventory/balances` — `Modules/Inventory/config/tenant_acl.php`. */
  inventoryBalances: 'inventory.balances.show',
  /** `/products` — `Modules/Product/config/tenant_acl.php`. */
  products: 'catalog.products.show',
  /** `/support-tickets` — `Modules/SupportTicket/config/tenant_acl.php`. */
  supportTickets: 'support-tickets.show',
  /** `/returns` — `Modules/OrderReturn/config/tenant_acl.php`. */
  returns: 'returns.show',
  /** `/payments` — `Modules/Payment/config/tenant_acl.php`. */
  payments: 'payments.show',
  /** `/users` — `Modules/User/config/tenant_acl.php`. Customers, on this surface. */
  users: 'users.show',
} as const satisfies Record<string, PermissionKey>;
