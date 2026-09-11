import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Product/config/tenant_acl.php` — three-segment keys; never parse them.
 *
 * Unlike the platform-admin surface, where `publish`, `export` and `import` are
 * catalogued but reach no route, **every key here is live**:
 *
 * ```php
 * catalog.products.show    -> index, show, listDropdown, variants.index
 * catalog.products.create  -> store
 * catalog.products.update  -> update, publish, unpublish,
 *                             variants generate/update/destroy,
 *                             images upload/reorder/delete
 * catalog.products.destroy -> destroy
 * catalog.products.export  -> export
 * catalog.products.import  -> import
 * ```
 *
 * Note what `update` covers: the whole variant and image surface is gated on it,
 * not on keys of their own. An operator who may edit a product may also generate
 * its variants and replace its photographs.
 *
 * `catalog.products.publish` exists in the catalogue but the publish routes are
 * gated on `update`, so holding it alone grants nothing. It is declared here for
 * completeness and deliberately not used to gate the publish action.
 */
export const PRODUCT_PERMISSIONS = {
  show: 'catalog.products.show',
  create: 'catalog.products.create',
  update: 'catalog.products.update',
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
