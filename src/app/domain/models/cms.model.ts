import type { ImageSource } from '@cartjoin/dashboard-core/image';
import { CmsPageStatus } from '@domain/enums/cms-page-status';
import { ContentBlockType } from '@domain/enums/content-block-type';
import { NavigationMenuItemLinkType } from '@domain/enums/navigation-menu-item-link-type';

/**
 * CMS — `Modules/CMS`, under the `/cms` prefix: pages, reusable content blocks
 * and navigation menus.
 *
 * Three things here are unlike the rest of this surface:
 *
 * 1. **A page's status is never part of its payload.** `StoreCmsPageRequest`
 *    and `UpdateCmsPageRequest` both omit it; a page starts as `DRAFT` and
 *    moves through `POST /publish`, `POST /archive` and `PATCH /status`, all
 *    gated on `cms-pages.publish` rather than `.update` — an editor may draft
 *    without holding the authority to put content live.
 * 2. **The transitions answer a message, not the page.** They return
 *    `{success, message}` with no resource, so a screen re-reads after one.
 * 3. **A menu item's `parent_id` may only name an item that already exists.**
 *    `NavigationMenuRepository::syncItems` creates new items *after* reading
 *    the surviving set, then nulls any `parent_id` outside it — so a child
 *    added in the same request as its parent silently lands at the top level.
 */

export interface CmsPageTranslation {
  title?: string | null;
  slug?: string | null;
  content?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
}

export interface CmsPageMedia {
  is_social?: boolean;
  id: number;
  url: string | null;
  file_name: string | null;
  variants?: readonly ImageSource[];
  mime_type: string | null;
  size: number | null;
  alt_text: string | null;
  alt_text_en?: string | null;
  alt_text_ar?: string | null;
  sort_order: number | null;
}

/** A page row. `title` and `content` are the **current locale's** values. */
export interface CmsPage {
  has_unpublished_changes?: boolean;
  scheduled_at?: string | null;
  editor_timezone?: string | null;
  schedule_error?: string | null;
  block_placements?: CmsBlockPlacement[];
  revision?: number;
  moderation_held_at?: string | null;
  moderation_reason?: string | null;
  id: number;
  slug: string | null;
  status: CmsPageStatus | null;
  status_label: string | null;
  published_at: string | null;
  sort_order: number | null;
  title: string | null;
  content: string | null;
  meta_title: string | null;
  meta_description: string | null;
  /** Present only when the media relation was loaded; there is no upload route. */
  media?: readonly CmsPageMedia[];
  translations: Record<string, CmsPageTranslation> | null;
  created_at: string | null;
  updated_at: string | null;
}

/** What one locale of a page carries on the way in. */
export interface CmsPageTranslationPayload {
  title: string;
  slug?: string;
  content?: string;
  meta_title?: string;
  meta_description?: string;
}

/**
 * `StoreCmsPageRequest` / `UpdateCmsPageRequest`.
 *
 * The tenant form supplies locale titles for server-generated slugs.
 */
export interface CmsPagePayload {
  revision?: number;
  block_placements?: CmsBlockPlacement[];
  slug?: string;
  sort_order?: number | null;
  en: CmsPageTranslationPayload;
  ar: CmsPageTranslationPayload;
}

/** `PATCH /cms/pages/{id}/status` — the only transition that takes a body. */
export interface CmsPageStatusPayload {
  status: CmsPageStatus;
}

export const CMS_PAGE_SLUG_MAX_LENGTH = 255;
export const CMS_PAGE_TITLE_MAX_LENGTH = 255;
export const CMS_PAGE_META_TITLE_MAX_LENGTH = 255;
export const CMS_PAGE_META_DESCRIPTION_MAX_LENGTH = 1000;
export const CMS_SORT_ORDER_MIN = 0;

/** `regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/` — kebab-case, enforced server-side. */
export const CMS_PAGE_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** `regex:/^[a-z0-9]+(?:_[a-z0-9]+)*$/` — snake_case keys and menu locations. */
export const CMS_MACHINE_KEY_PATTERN = /^[a-z0-9]+(?:_[a-z0-9]+)*$/;

/**
 * `CmsPageStatus::allowedTransitions()`, mirrored so the UI offers only the
 * moves the server will accept — an illegal one is a 422, not a 403.
 *
 * `ARCHIVED → DRAFT` is the restore path: content the platform force-archived
 * is revised as a draft and republished rather than being lost.
 */
export const CMS_PAGE_TRANSITIONS: Record<CmsPageStatus, readonly CmsPageStatus[]> = {
  [CmsPageStatus.DRAFT]: [CmsPageStatus.PUBLISHED, CmsPageStatus.ARCHIVED],
  [CmsPageStatus.PUBLISHED]: [CmsPageStatus.ARCHIVED],
  [CmsPageStatus.ARCHIVED]: [CmsPageStatus.DRAFT],
};

export function cmsPageTransitions(
  status: CmsPageStatus | null | undefined,
): readonly CmsPageStatus[] {
  return status === null || status === undefined ? [] : CMS_PAGE_TRANSITIONS[status];
}

export function canTransitionCmsPage(
  status: CmsPageStatus | null | undefined,
  target: CmsPageStatus,
): boolean {
  return cmsPageTransitions(status).includes(target);
}

/** Only a published page is on the storefront. */
export function isCmsPageLive(status: CmsPageStatus | null | undefined): boolean {
  return status === CmsPageStatus.PUBLISHED;
}

export interface ContentBlockTranslation {
  title?: string | null;
  body?: string | null;
  image_alt?: string | null;
  cta_label?: string | null;
  content?: string | null;
}

export interface ContentBlock {
  has_unpublished_changes?: boolean;
  image_url?: string | null;
  link_url?: string | null;
  product_ids?: number[];
  revision?: number;
  moderation_held_at?: string | null;
  moderation_reason?: string | null;
  id: number;
  /** snake_case machine key, unique per tenant (e.g. `footer_text`). */
  key: string | null;
  type: ContentBlockType | null;
  type_label: string | null;
  is_active: number | null;
  /** The **current locale's** content. */
  content: string | null;
  translations: Record<string, ContentBlockTranslation> | null;
  created_at: string | null;
  updated_at: string | null;
}

/**
 * `StoreContentBlockRequest` / `UpdateContentBlockRequest`.
 *
 * Every content field is `nullable`, so an empty locale is legal — a block may
 * be created as a placeholder and filled in later.
 */
export interface ContentBlockPayload {
  revision?: number;
  image_url?: string | null;
  link_url?: string | null;
  product_ids?: number[];
  key: string;
  type?: ContentBlockType | null;
  is_active?: 0 | 1;
  en: ContentBlockTranslation;
  ar: ContentBlockTranslation;
}

export const CONTENT_BLOCK_KEY_MAX_LENGTH = 255;

export interface NavigationMenuTranslation {
  name?: string | null;
  slug?: string | null;
}

/**
 * One menu entry. `link_type` is derived server-side from `entity_type` and
 * `url`; `link_target` is the resolved destination — the linked entity's slug,
 * the raw URL, or `null` for a plain label or a target that has since been
 * deleted.
 */
export interface NavigationMenuItem {
  translations?: Record<string, { label?: string | null }> | null;
  href?: string | null;
  target_available?: boolean;
  id: number;
  parent_id: number | null;
  label: string | null;
  sort_order: number | null;
  target: string | null;
  is_active: number | null;
  link_type: NavigationMenuItemLinkType | null;
  link_type_label: string | null;
  entity_type: number | null;
  entity_id: number | null;
  url: string | null;
  link_target: string | null;
}

export interface NavigationMenu {
  has_unpublished_changes?: boolean;
  revision?: number;
  moderation_held_at?: string | null;
  moderation_reason?: string | null;
  id: number;
  /** snake_case location a storefront renders against (`header`, `footer`). */
  location: string | null;
  is_active: number | null;
  name: string | null;
  slug: string | null;
  /** Ordered by the relation itself; present when the items relation loaded. */
  items?: readonly NavigationMenuItem[];
  translations: Record<string, NavigationMenuTranslation> | null;
  created_at: string | null;
  updated_at: string | null;
}

/**
 * One item as submitted. `id` identifies an item to keep and update; an item
 * without one is created, and any existing item the payload omits is deleted.
 */
export interface NavigationMenuItemPayload {
  client_id?: string;
  parent_client_id?: string | null;
  translations?: Record<string, { label: string }>;
  id?: number | null;
  label: string;
  url?: string | null;
  entity_type?: number | null;
  entity_id?: number | null;
  parent_id?: number | null;
  sort_order?: number | null;
  target?: string | null;
  is_active?: 0 | 1;
}

/**
 * `StoreNavigationMenuRequest` / `UpdateNavigationMenuRequest`.
 *
 * ⚠️ **`items` is a whole-set replacement, not a delta.** Sending it deletes
 * every item it does not name; omitting the key entirely leaves the existing
 * items untouched — which is how the menu can be renamed without resending its
 * structure.
 */
export interface NavigationMenuPayload {
  revision?: number;
  location: string;
  is_active?: 0 | 1;
  en: { name: string; slug?: string };
  ar: { name: string; slug?: string };
  items?: readonly NavigationMenuItemPayload[];
}

export const NAVIGATION_MENU_LOCATION_MAX_LENGTH = 255;
export const NAVIGATION_MENU_ITEM_LABEL_MAX_LENGTH = 255;
export const NAVIGATION_MENU_ITEM_URL_MAX_LENGTH = 255;

/** `in:_self,_blank,_parent,_top` — the anchor targets the API accepts. */
export const NAVIGATION_MENU_ITEM_TARGETS = ['_self', '_blank', '_parent', '_top'] as const;
export type NavigationMenuItemTarget = (typeof NAVIGATION_MENU_ITEM_TARGETS)[number];

/**
 * The two link types an item may be **stored** with —
 * `NavigationMenuItemLinkType::storableEntityTypes()`. `EXTERNAL` and `NONE`
 * are derived from the absence of an `entity_type`, never submitted as one.
 */
export const NAVIGATION_MENU_ITEM_ENTITY_TYPES = [
  NavigationMenuItemLinkType.CMS_PAGE,
  NavigationMenuItemLinkType.CATEGORY,
  NavigationMenuItemLinkType.PRODUCT,
] as const;

/** How an item is edited: the three shapes the form offers, not the enum. */
export type NavigationMenuItemLinkKind = 'entity' | 'external' | 'none';

export function navigationItemLinkKind(
  item: Pick<NavigationMenuItem, 'entity_type' | 'url'>,
): NavigationMenuItemLinkKind {
  if (item.entity_type !== null && item.entity_type !== undefined) {
    return 'entity';
  }
  return item.url ? 'external' : 'none';
}

/**
 * Reads a translation bundle's value for one locale, without assuming it
 * exists — the same helper shape the other translatable features use.
 */
export function cmsTranslation<T>(
  translations: Record<string, T> | null | undefined,
  locale: string,
): Partial<T> {
  return translations?.[locale] ?? {};
}

export interface CmsBlockPlacement {
  block_id: number;
  sort_order: number;
}
