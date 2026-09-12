import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/CMS/config/tenant_acl.php`, as applied in the three controller
 * constructors.
 *
 * **Pages have a fifth key.** `cms-pages.publish` gates all three lifecycle
 * routes — `publish`, `archive` and the generic `PATCH /status` — and is
 * deliberately separate from `.update`: an editor may draft content without
 * holding the authority to put it live, or to take it down.
 *
 * Blocks and menus have the conventional four, with `toggle-is-active` gated
 * on `update` rather than a key of its own.
 */
export const CMS_PAGE_PERMISSIONS = {
  show: 'cms-pages.show',
  create: 'cms-pages.create',
  update: 'cms-pages.update',
  /** Publish, archive, and restore an archived page to draft. */
  publish: 'cms-pages.publish',
  destroy: 'cms-pages.destroy',
} as const satisfies Record<string, PermissionKey>;

export const CONTENT_BLOCK_PERMISSIONS = {
  show: 'content-blocks.show',
  create: 'content-blocks.create',
  /** Edit and toggle. */
  update: 'content-blocks.update',
  destroy: 'content-blocks.destroy',
} as const satisfies Record<string, PermissionKey>;

export const NAVIGATION_MENU_PERMISSIONS = {
  show: 'navigation-menus.show',
  create: 'navigation-menus.create',
  /** Edit, including replacing the item set, and toggle. */
  update: 'navigation-menus.update',
  destroy: 'navigation-menus.destroy',
} as const satisfies Record<string, PermissionKey>;
