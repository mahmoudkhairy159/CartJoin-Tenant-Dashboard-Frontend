export const HERO_FIELDS = ['heading', 'description', 'primary_label', 'secondary_label'] as const;
export const COLOR_FIELDS = ['background', 'text', 'accent', 'accent_text'] as const;
export const DESIGN_LOCALES = ['en', 'ar'] as const;
export const DESIGN_THEMES = ['noir', 'ivory'] as const;
export const DESIGN_COLOR_DEFAULTS = {
  noir: { background: '#090808', text: '#f9f7f4', accent: '#d8b984', accent_text: '#090808' },
  ivory: { background: '#f2efec', text: '#191715', accent: '#755825', accent_text: '#fdfcfb' },
} as const;
export const TEMPLATE_FIELDS = ['heading', 'description'] as const;
export const CHROME_FIELDS = ['favicon_url', 'share_image_url'] as const;
export const DESIGN_TEMPLATES = [
  'shop',
  'product',
  'vendors',
  'vendor',
  'brands',
  'flash',
  'branches',
  'faqs',
  'journal',
  'page',
  'cart',
  'checkout',
  'account',
  'orders',
  'invoice',
  'returns',
  'wishlist',
  'reviews',
  'wallet',
  'loyalty',
  'gift_cards',
  'payments',
  'profile',
  'notifications',
  'support',
  'tracking',
  'sign_in',
  'forgot',
  'verify',
  'reset_password',
  'maintenance',
  'not_found',
  'home_quote',
  'home_story',
  'home_chapters',
  'home_ribbon',
  'home_brand_wall',
] as const;
export const DESIGN_SECTIONS = [
  'hero',
  'makers',
  'departments',
  'newest',
  'promotions',
  'featured',
  'chapters',
  'ribbon',
  'brand_wall',
  'quote',
  'story',
  'trust',
] as const;

export type DesignTemplate = (typeof DESIGN_TEMPLATES)[number];
type DesignSection = (typeof DESIGN_SECTIONS)[number];
export type DesignLocale = (typeof DESIGN_LOCALES)[number];

type Overrides<Field extends string> = Partial<Record<Field, string | null>>;

export interface StorefrontDesign {
  site_name?: string | null;
  logo_url?: string | null;
  announcement_text?: Overrides<DesignLocale> | null;
  hero?: Partial<Record<DesignLocale, Overrides<(typeof HERO_FIELDS)[number]>>>;
  colors?: Partial<
    Record<(typeof DESIGN_THEMES)[number], Overrides<(typeof COLOR_FIELDS)[number]>>
  >;
  templates?: Partial<
    Record<
      DesignTemplate,
      Partial<Record<DesignLocale, Overrides<(typeof TEMPLATE_FIELDS)[number]>>>
    >
  >;
  sections?: Partial<Record<DesignSection, boolean | null>>;
  chrome?: Overrides<(typeof CHROME_FIELDS)[number]>;
}

export interface StorefrontDesignWorkspace {
  draft: StorefrontDesign;
  published: StorefrontDesign;
  revision: number;
  preview_url: string | null;
  preview_tenant_key: string;
  has_banner_changes?: boolean;
  preview_banners?: readonly { id: number; placement: string }[];
}

export interface StorefrontPublication {
  id: number;
  revision: number;
  scope: 'baseline' | 'design' | 'home';
  actor_id: number | null;
  published_at: string;
}
