import { SeoEntityType } from '@domain/enums/seo-entity-type';
import { SeoRedirectType } from '@domain/enums/seo-redirect-type';

/**
 * SEO — `Modules/Seo`.
 *
 * Four unrelated things behind one permission group: URL redirects, per-entity
 * meta overrides, six tenant settings, and a manual sitemap rebuild.
 *
 * Three contract facts shape the client:
 *
 * - **Each of the four has its own permission key**, so a role can manage
 *   redirects without touching settings, and the screens gate independently.
 * - **The meta route is keyed by an entity-type *slug*, not the enum value** —
 *   `GET /seo/meta/product/42`. An unknown slug is a **404**, not a 422.
 * - **The meta response is override-or-default**: it always answers a complete
 *   block, and `override_id` is what says whether any of it was actually
 *   overridden for this entity or is simply the computed default.
 */

// ---------------------------------------------------------------------------
// Redirects
// ---------------------------------------------------------------------------

export interface SeoRedirect {
  id: number;
  from_path: string;
  to_path: string;
  type: SeoRedirectType | number | null;
  type_label?: string | null;
  is_active: boolean | number | null;
  /** How often this redirect has actually fired — read-only, never submitted. */
  hit_count: number | null;
  created_at: string | null;
  updated_at: string | null;
}

/**
 * `StoreSeoRedirectRequest`. `is_active` is a real boolean here, not the
 * `0 | 1` tinyint most of this surface uses.
 *
 * The service collapses redirect chains and refuses loops on **every** write,
 * so a rejected save is a domain refusal rather than a validation slip.
 */
export interface SeoRedirectPayload {
  from_path: string;
  to_path: string;
  type: SeoRedirectType;
  is_active?: boolean;
}

export const SEO_PATH_MAX_LENGTH = 500;

/** A redirect to itself is the one loop the client can see before sending. */
export function isSelfRedirect(from: string, to: string): boolean {
  return normalisePath(from) === normalisePath(to);
}

function normalisePath(path: string): string {
  const trimmed = path.trim().replace(/\/+$/, '');
  return trimmed.length > 0 ? trimmed.toLowerCase() : '/';
}

// ---------------------------------------------------------------------------
// Meta overrides
// ---------------------------------------------------------------------------

/**
 * The complete meta block for one entity.
 *
 * Every field is the **effective** value — the override when one exists, the
 * computed default otherwise — so a blank field means "nothing anywhere", not
 * "not overridden". `override_id` is the only way to tell the two apart, and
 * `json_ld` is attached only for entity types that have a builder.
 */
export interface SeoMeta {
  entity_type: string | null;
  entity_id: number | null;
  title: string | null;
  description: string | null;
  keywords: string | null;
  canonical_url: string | null;
  og_image: string | null;
  og_image_url: string | null;
  noindex: boolean;
  /** `null` when nothing has been overridden for this entity. */
  override_id: number | null;
  json_ld?: Record<string, unknown>;
}

export interface SeoMetaPayload {
  title?: string | null;
  description?: string | null;
  keywords?: string | null;
  og_image?: string | null;
  canonical_url?: string | null;
  noindex?: boolean;
}

export const SEO_META_TITLE_MAX_LENGTH = 200;
export const SEO_META_DESCRIPTION_MAX_LENGTH = 5000;
export const SEO_META_KEYWORDS_MAX_LENGTH = 2000;
export const SEO_META_URL_MAX_LENGTH = 500;

/**
 * The slug each entity type is addressed by.
 *
 * `SeoEntityType::slug()` is the server's mapping and the generated enum does
 * not carry it, so it is mirrored here — one place, checked by a spec, rather
 * than a string literal at every call site.
 */
export const SEO_ENTITY_SLUGS: Readonly<Record<SeoEntityType, string>> = {
  [SeoEntityType.PRODUCT]: 'product',
  [SeoEntityType.CATEGORY]: 'category',
  [SeoEntityType.PAGE]: 'page',
  [SeoEntityType.BRAND]: 'brand',
};

export function seoEntitySlug(type: SeoEntityType): string {
  return SEO_ENTITY_SLUGS[type];
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

/** The sitemap's `changefreq`, validated as a bare string list, not an enum. */
export const SEO_SITEMAP_FREQUENCIES = ['daily', 'weekly', 'monthly'] as const;
export type SeoSitemapFrequency = (typeof SEO_SITEMAP_FREQUENCIES)[number];

/**
 * The six SEO fields that live on `tenant_settings`.
 *
 * ⚠️ `SeoSettingsController::update` runs `array_filter(..., !== null)` before
 * saving, so **sending `null` does not clear a field** — it is dropped. An
 * empty string is what clears one, which is what the form sends.
 */
export interface SeoSettings {
  seo_google_analytics_id: string | null;
  seo_google_tag_manager_id: string | null;
  seo_facebook_pixel_id: string | null;
  seo_robots_custom: string | null;
  seo_noindex_out_of_stock: boolean | number | null;
  seo_sitemap_change_frequency: SeoSitemapFrequency | string | null;
}

export interface SeoSettingsPayload {
  seo_google_analytics_id?: string;
  seo_google_tag_manager_id?: string;
  seo_facebook_pixel_id?: string;
  seo_robots_custom?: string;
  seo_noindex_out_of_stock?: boolean;
  seo_sitemap_change_frequency?: SeoSitemapFrequency;
}

export const SEO_TRACKING_ID_MAX_LENGTH = 50;
export const SEO_ROBOTS_MAX_LENGTH = 5000;
