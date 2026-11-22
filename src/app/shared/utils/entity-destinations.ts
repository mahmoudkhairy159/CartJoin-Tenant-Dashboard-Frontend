import { PermissionKey } from '@core/authorization/permission-keys';
import { TENANT_BRANCH_PERMISSIONS } from '@features/tenant-branches/tenant-branches.permissions';

/**
 * Only implemented, independently guarded detail destinations.
 *
 * This map grows one entry per feature as the phases land. Each `permission` is
 * checked against the generated {@link PermissionKey} union by the `satisfies`
 * clause below, so a typo or a key the tenant guard does not own fails to
 * compile. When a feature ships its own `<feature>.permissions.ts`, replace the
 * literal here with that constant — the admin dashboard's convention.
 *
 * Destinations that exist on the platform-admin surface but NOT here, because
 * the tenant guard exposes no such route: `admin`, `role`, `tenant` (the acting
 * tenant is `/my-store`, a singleton with no id), `vendor`, `vendor-admin`,
 * `vendor-role`.
 *
 * `cms-page`, `content-block`, `navigation-menu`, `faq` and `faq-category` were
 * held back while their features had no detail screen: `createCrudRoutes` only
 * emits a `:id` route when the feature supplies a `detail` loader, and until
 * those five did, their only `:id` route was `:id/edit` — a form gated on
 * `update`, which is not a detail destination. All five now ship one, each
 * guarded by its own `show` key, so all five are registered below.
 */
export const ENTITY_DESTINATIONS = {
  'tenant-admin': { path: ['/tenant-admins'], permission: 'tenant-admins.show' },
  'tenant-role': { path: ['/tenant-roles'], permission: 'tenant-roles.show' },
  'tenant-branch': { path: ['/tenant-branches'], permission: TENANT_BRANCH_PERMISSIONS.show },
  brand: { path: ['/brands'], permission: 'brands.show' },
  category: { path: ['/categories'], permission: 'categories.show' },
  tax: { path: ['/taxes'], permission: 'taxes.show' },
  banner: { path: ['/banners'], permission: 'banners.show' },
  product: { path: ['/products'], permission: 'catalog.products.show' },
  user: { path: ['/users'], permission: 'users.show' },
  order: { path: ['/orders'], permission: 'orders.show' },
  'shipping-zone': { path: ['/shipping-zones'], permission: 'shipping-zones.show' },
  'shipping-method': { path: ['/shipping-methods'], permission: 'shipping-methods.show' },
  shipment: { path: ['/shipments'], permission: 'shipments.show' },
  coupon: { path: ['/coupons'], permission: 'coupons.show' },
  promotion: { path: ['/promotions'], permission: 'promotions.show' },
  'flash-sale': { path: ['/flash-sales'], permission: 'flash-sales.show' },
  review: { path: ['/reviews'], permission: 'reviews.show' },
  question: { path: ['/questions'], permission: 'reviews.show' },
  settlement: { path: ['/settlements'], permission: 'settlements.show' },
  payout: { path: ['/payouts'], permission: 'payouts.show' },
  /**
   * `settlement-settings.update`: the per-vendor route is the editor, guarded
   * by `update`, so a `show`-only role would be refused at the door.
   */
  'settlement-setting': {
    path: ['/settlement-settings'],
    permission: 'settlement-settings.update',
  },
  commission: { path: ['/commissions'], permission: 'commission.show' },
  /**
   * `commission.manage`, not `commission.show`: `CommissionRuleController`
   * applies `manage` to every action including reads, and `/commission-rules`
   * is guarded by it in `app.routes.ts`. A `show`-only role that saw a link
   * here would be refused by the route guard — a dead link.
   */
  'commission-rule': { path: ['/commission-rules'], permission: 'commission.manage' },
  // No `commission-adjustment` entry: `/commission-adjustments` is a list-only
  // route with no `:id` child, so a link would land on the list, not the record.
  invoice: { path: ['/invoices'], permission: 'invoices.show' },
  return: { path: ['/returns'], permission: 'returns.show' },
  refund: { path: ['/refunds'], permission: 'refunds.show' },
  /**
   * `loyalty.tiers.manage`: the tier record route is the editor, guarded by
   * `manage`, so a `show`-only role would be refused at the door.
   */
  'loyalty-tier': { path: ['/loyalty/tiers'], permission: 'loyalty.tiers.manage' },
  'wallet-case': {
    path: ['/wallet/reconciliation-cases'],
    permission: 'wallet.reconciliation.show',
  },
  'inventory-adjustment': {
    path: ['/inventory/adjustments'],
    permission: 'inventory.adjustments.show',
  },
  'price-list': { path: ['/price-lists'], permission: 'price_lists.show' },
  'user-group': { path: ['/user-groups'], permission: 'user_groups.show' },
  'tenant-vendor': { path: ['/tenant-vendors'], permission: 'tenant-vendors.show' },
  /**
   * The three CMS resources sit under the module's own `/cms` path segment,
   * matching `Modules/Cms/routes/tenant-api.php`.
   */
  'cms-page': { path: ['/cms/pages'], permission: 'cms-pages.show' },
  'content-block': { path: ['/cms/content-blocks'], permission: 'content-blocks.show' },
  'navigation-menu': { path: ['/cms/navigation-menus'], permission: 'navigation-menus.show' },
  faq: { path: ['/faqs'], permission: 'faqs.show' },
  'faq-category': { path: ['/faq-categories'], permission: 'faq-categories.show' },
} as const satisfies Record<string, { path: readonly string[]; permission: PermissionKey }>;

export type EntityType = keyof typeof ENTITY_DESTINATIONS;

/**
 * A route key is not always a numeric primary key. Loyalty tiers and wallet
 * reconciliation cases are addressed by an opaque `public_id` (the route
 * constrains it with `whereUuid`), and a settlement setting is addressed by its
 * vendor id — so a destination id is whatever that resource's own route takes,
 * not necessarily `row.id`.
 */
export type EntityId = number | string;

export interface EntityReference {
  type: EntityType;
  id: EntityId | null | undefined;
}

/**
 * Builds the router commands for a destination, or `null` when the id cannot
 * address a record — a missing id must degrade to readable text, never to a
 * link that 404s.
 */
export function entityCommands(
  type: EntityType,
  id: EntityId | null | undefined,
): (string | number)[] | null {
  if (typeof id === 'number') {
    return Number.isSafeInteger(id) && id > 0 ? [...ENTITY_DESTINATIONS[type].path, id] : null;
  }
  const key = typeof id === 'string' ? id.trim() : '';
  return key ? [...ENTITY_DESTINATIONS[type].path, key] : null;
}

/**
 * Maps a polymorphic actor type to a destination.
 *
 * Resources emit `Str::snake(class_basename($actor))`; never infer a route from
 * an arbitrary morph string. On this surface only `tenant_admin` resolves: an
 * `admin`, `vendor_admin`, or `user` actor is real and should still render its
 * name, but has no tenant-side detail page to link to.
 */
export function auditEntityType(type: string | null | undefined): EntityType | null {
  switch (type) {
    case 'tenant_admin':
      return 'tenant-admin';
    default:
      return null;
  }
}
