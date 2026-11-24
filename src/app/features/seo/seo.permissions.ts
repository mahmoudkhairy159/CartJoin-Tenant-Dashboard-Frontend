import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Seo/config/tenant_acl.php` — four keys, one per controller, each
 * applied to the **whole** controller rather than per action.
 *
 * That is the distinction worth stating: `seo.redirects.manage` covers reading
 * the redirect list as well as writing it, and `seo.meta.manage` covers
 * reading a meta block as well as overriding it. There is no read-only view of
 * either, so a role either manages that area or cannot see it at all.
 */
export const SEO_PERMISSIONS = {
  /** List, create, update and delete redirects — one key for all four. */
  redirects: 'seo.redirects.manage',
  /** Read and override an entity's meta block. */
  meta: 'seo.meta.manage',
  /** Read and write the six tenant SEO settings. */
  settings: 'seo.settings.manage',
  /** Queue a sitemap rebuild; the same work the nightly job does. */
  sitemap: 'seo.sitemap.regenerate',
} as const satisfies Record<string, PermissionKey>;

export const SEO_SETTINGS_ROUTE_PERMISSIONS = [SEO_PERMISSIONS.settings, SEO_PERMISSIONS.sitemap] as const;
