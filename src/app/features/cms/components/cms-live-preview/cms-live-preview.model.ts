export type CmsPreviewKind = 'pages' | 'content-blocks' | 'navigation-menus';
export type CmsPreviewLocale = 'en' | 'ar';
export type CmsMenuLocation = 'header' | 'footer' | 'mobile';

export interface CmsPreviewBlock {
  key: string;
  type: number;
  format: 'html' | 'text' | 'markdown' | 'image_cta' | 'product_list';
  title: string;
  body: string;
  content: string;
  rendered_html?: string;
  image_url: string | null;
  image_alt: string | null;
  link_url: string | null;
  cta_label: string | null;
  products?: { id: number; title: string; slug: string; href: string; image_url?: string | null }[];
}

export interface CmsPreviewMenuItem {
  id: number;
  parent_id: number | null;
  label: string;
  href: string | null;
  url: string | null;
  sort_order: number;
  target: string;
  link_type: number;
  is_active: number;
  children?: CmsPreviewMenuItem[];
}

export interface CmsPreviewVariant {
  title?: string;
  html?: string;
  block?: CmsPreviewBlock;
  menu?: {
    location: CmsMenuLocation;
    name: string;
    items: CmsPreviewMenuItem[];
    tree?: CmsPreviewMenuItem[];
  };
  location?: CmsMenuLocation;
  blocks?: CmsPreviewBlock[];
}

export type CmsPreviewDraft = Record<CmsPreviewLocale, CmsPreviewVariant>;

export interface CmsPreviewContext {
  preview_url: string | null;
  preview_tenant_key: string;
}
