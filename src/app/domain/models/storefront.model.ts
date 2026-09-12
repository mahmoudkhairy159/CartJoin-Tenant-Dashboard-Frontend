/**
 * Storefront — `Modules/Storefront`.
 *
 * The acting store's own public-surface settings and home-page layout. Both
 * routes are singletons resolved from the JWT; neither takes an id, so
 * cross-tenant access is unrepresentable.
 *
 * ⚠️ **Images round-trip asymmetrically.** `StorefrontSettingsResource`
 * answers `logo_url`, `favicon_url` and `og_default_image_url` — resolved,
 * absolute URLs — while `UpdateStorefrontSettingsRequest` accepts `logo`,
 * `favicon` and `og_default_image`, which are **paths** of at most 255
 * characters. There is no upload route on this guard, so the dashboard shows
 * the resolved URL and edits the path, and says so.
 */

/** The three section kinds `Rule::in` accepts on the home layout. */
export const HOME_SECTION_TYPES = [
  'banner_placement',
  'featured_category',
  'featured_products',
] as const;

export type HomeSectionType = (typeof HOME_SECTION_TYPES)[number];

/**
 * One home-page section.
 *
 * The validation is a flat whitelist rather than a discriminated union —
 * every optional key is allowed on every type — so which fields *matter*
 * depends on `type` and is the client's job to present.
 */
export interface HomeSection {
  type: HomeSectionType;
  /** `banner_placement` only: which banner slot to render. */
  placement?: string | null;
  /** `featured_category` only. */
  category_id?: number | null;
  label?: string | null;
  /** `featured_products` and `featured_category`: 1–48. */
  limit?: number | null;
}

export interface HomeConfig {
  sections?: HomeSection[];
  [key: string]: unknown;
}

export const HOME_SECTION_LIMIT_MIN = 1;
export const HOME_SECTION_LIMIT_MAX = 48;
export const HOME_PLACEMENT_MAX_LENGTH = 100;
export const HOME_LABEL_MAX_LENGTH = 100;

/** Which extra fields a section type actually uses. */
export function sectionUsesPlacement(type: HomeSectionType): boolean {
  return type === 'banner_placement';
}

export function sectionUsesCategory(type: HomeSectionType): boolean {
  return type === 'featured_category';
}

export function sectionUsesLimit(type: HomeSectionType): boolean {
  return type === 'featured_products' || type === 'featured_category';
}

/**
 * Strips the keys a section type does not use.
 *
 * The API would accept them — the rules are a flat whitelist — but storing a
 * `category_id` on a `featured_products` section leaves a value the storefront
 * ignores and the next editor has to wonder about.
 */
export function pruneSection(section: HomeSection): HomeSection {
  return {
    type: section.type,
    ...(sectionUsesPlacement(section.type) && section.placement
      ? { placement: section.placement }
      : {}),
    ...(sectionUsesCategory(section.type) && section.category_id
      ? { category_id: section.category_id }
      : {}),
    ...(section.label ? { label: section.label } : {}),
    ...(sectionUsesLimit(section.type) && section.limit ? { limit: section.limit } : {}),
  };
}

export interface StorefrontSettings {
  announcement_bar_enabled: boolean;
  announcement_bar_text: string | null;
  announcement_bar_url: string | null;
  maintenance_mode: boolean;
  maintenance_message: string | null;
  cookie_consent_enabled: boolean;
  footer_copyright_text: string | null;
  social_links: Record<string, string> | null;
  custom_css: string | null;
  /** Resolved URLs — the editable counterparts are `favicon`, `logo`, … */
  favicon_url: string | null;
  logo_url: string | null;
  og_default_image_url: string | null;
  home_config: HomeConfig | null;
  updated_at: string | null;
}

/**
 * `UpdateStorefrontSettingsRequest`. Every field is `sometimes`, so a partial
 * payload is legitimate — but the form sends the whole set, because a settings
 * screen that silently keeps a stale value it displayed as blank would lie.
 */
export interface StorefrontSettingsPayload {
  announcement_bar_enabled?: boolean;
  announcement_bar_text?: string | null;
  announcement_bar_url?: string | null;
  maintenance_mode?: boolean;
  maintenance_message?: string | null;
  cookie_consent_enabled?: boolean;
  footer_copyright_text?: string | null;
  social_links?: Record<string, string> | null;
  custom_css?: string | null;
  /** Paths, not URLs — see the module note. */
  favicon?: string | null;
  logo?: string | null;
  og_default_image?: string | null;
  home_config?: HomeConfig | null;
}

export interface HomeConfigPayload {
  home_config: HomeConfig;
}

export const STOREFRONT_TEXT_MAX_LENGTH = 255;
export const STOREFRONT_MESSAGE_MAX_LENGTH = 1000;
