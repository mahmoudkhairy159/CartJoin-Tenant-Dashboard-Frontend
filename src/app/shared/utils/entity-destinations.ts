import { PermissionKey } from '@core/authorization/permission-keys';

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
 */
export const ENTITY_DESTINATIONS = {
  'tenant-admin': { path: ['/tenant-admins'], permission: 'tenant-admins.show' },
  'tenant-role': { path: ['/tenant-roles'], permission: 'tenant-roles.show' },
  'tenant-branch': { path: ['/tenant-branches'], permission: 'my-tenant-management.show' },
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
} as const satisfies Record<string, { path: readonly string[]; permission: PermissionKey }>;

export type EntityType = keyof typeof ENTITY_DESTINATIONS;

export interface EntityReference {
  type: EntityType;
  id: number | null | undefined;
}

export function entityCommands(
  type: EntityType,
  id: number | null | undefined,
): (string | number)[] | null {
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0
    ? [...ENTITY_DESTINATIONS[type].path, id]
    : null;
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
