import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Faqs/config/tenant_acl.php` — the conventional four keys per
 * resource, applied in both controller constructors.
 *
 * Two things worth stating:
 *
 * - **`toggle-is-active` is gated on `update`**, not on a key of its own, and
 *   so is **`reorder`** — reordering the list is an edit like any other.
 * - **There is no export and no `list-dropdown`.** The FAQ form's category
 *   picker therefore reads the category *list* and projects it, because
 *   calling a dropdown route here would 404.
 */
export const FAQ_PERMISSIONS = {
  show: 'faqs.show',
  create: 'faqs.create',
  /** Edit, toggle and reorder. */
  update: 'faqs.update',
  destroy: 'faqs.destroy',
} as const satisfies Record<string, PermissionKey>;

export const FAQ_CATEGORY_PERMISSIONS = {
  show: 'faq-categories.show',
  create: 'faq-categories.create',
  update: 'faq-categories.update',
  destroy: 'faq-categories.destroy',
} as const satisfies Record<string, PermissionKey>;
