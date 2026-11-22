/**
 * Storefront — `Modules/Storefront`.
 *
 * The acting store's own public-surface settings and home-page layout. Both
 * routes are singletons resolved from the JWT; neither takes an id, so
 * cross-tenant access is unrepresentable.
 *
 * Branding exposes editable values and resolved preview URLs separately so
 * existing storage-backed assets survive changes to unrelated settings.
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
  labels?: Partial<Record<'en' | 'ar', string | null>>;
  /** `featured_products` and `featured_category`: 1–48. */
  limit?: number | null;
}

export interface HomeConfig {
  sections?: HomeSection[];
  [key: string]: unknown;
}

export interface HomeLayoutWorkspace {
  home_config: HomeConfig;
  published_home_config: HomeConfig | null;
  revision: number;
  preview_url: string | null;
  preview_tenant_key: string;
}

export interface HomeLayoutPreview {
  uses_custom_layout: boolean;
  sections: readonly unknown[];
}

export const HOME_SECTION_LIMIT_MIN = 1;
export const HOME_SECTION_LIMIT_MAX = 48;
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
    ...(sectionUsesLimit(section.type) && section.labels && Object.values(section.labels).some(Boolean)
      ? { labels: section.labels }
      : {}),
    ...(sectionUsesLimit(section.type) && section.limit ? { limit: section.limit } : {}),
  };
}

export const ANNOUNCEMENT_PAGES = ['home', 'shop', 'product', 'flash', 'content', 'cart', 'checkout'] as const;
export type AnnouncementPage = (typeof ANNOUNCEMENT_PAGES)[number];

export interface StorefrontSettings {
  guest_checkout_enabled?: boolean;
  announcement_bar_enabled: boolean;
  announcement_bar_text: string | null;
  announcement_bar_url: string | null;
  announcement_bar_pages?: AnnouncementPage[];
  announcement_bar_expires_at?: string | null;
  maintenance_mode: boolean;
  maintenance_message: string | null;
  cookie_consent_enabled: boolean;
  footer_copyright_text: string | null;
  social_links: Record<string, string> | null;
  favicon: string | null;
  logo: string | null;
  favicon_url: string | null;
  logo_url: string | null;
  home_config: HomeConfig | null;
  updated_at: string | null;
}

/**
 * An omitted branding URL keeps the existing asset. An explicit null removes it.
 */
export interface StorefrontSettingsPayload {
  guest_checkout_enabled?: boolean;
  announcement_bar_enabled?: boolean;
  announcement_bar_text?: string | null;
  announcement_bar_url?: string | null;
  announcement_bar_pages?: AnnouncementPage[] | null;
  announcement_bar_expires_at?: string | null;
  maintenance_mode?: boolean;
  maintenance_message?: string | null;
  cookie_consent_enabled?: boolean;
  footer_copyright_text?: string | null;
  social_links?: Record<string, string> | null;
  favicon?: string | null;
  logo?: string | null;
  home_config?: HomeConfig | null;
}

export interface HomeConfigPayload {
  home_config: HomeConfig;
}

export const STOREFRONT_TEXT_MAX_LENGTH = 255;
export const STOREFRONT_MESSAGE_MAX_LENGTH = 1000;
