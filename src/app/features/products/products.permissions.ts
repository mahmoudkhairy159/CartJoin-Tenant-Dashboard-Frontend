import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Product/config/tenant_acl.php` — three-segment keys; never parse them.
 *
 * Every key here is enforced by the current tenant routes:
 *
 * ```php
 * catalog.products.show    -> index, show, listDropdown, variants.index
 * catalog.products.create  -> store
 * catalog.products.update  -> update,
 *                             variants generate/update/destroy,
 *                             images upload/reorder/delete
 * catalog.products.destroy -> destroy
 * catalog.products.export  -> export
 * catalog.products.import  -> import
 * catalog.products.publish -> publish, reject, unpublish
 * ```
 *
 * Note what `update` covers: the whole variant and image surface is gated on it,
 * not on keys of their own. An operator who may edit a product may also generate
 * its variants and replace its photographs.
 *
 * Public-content changes on an active offer additionally require publisher
 * authority. Ordinary price and stock servicing do not invalidate review.
 */
export const PRODUCT_PERMISSIONS = {
  show: 'catalog.products.show',
  create: 'catalog.products.create',
  update: 'catalog.products.update',
  publish: 'catalog.products.publish',
  destroy: 'catalog.products.destroy',
  export: 'catalog.products.export',
  import: 'catalog.products.import',
} as const satisfies Record<string, PermissionKey>;

/**
 * The single key the whole attributes feature is gated on — groups, attributes
 * and values alike, for reads and writes.
 */
export const ATTRIBUTE_PERMISSIONS = {
  manage: 'catalog.attributes.manage',
} as const satisfies Record<string, PermissionKey>;
