import { I18nService } from '@core/i18n/i18n.service';
import { CmsPageStatus, CmsPageStatusValues } from '@domain/enums/cms-page-status';
import { ContentBlockType, ContentBlockTypeValues } from '@domain/enums/content-block-type';
import {
  NavigationMenuItemLinkType,
  NavigationMenuItemLinkTypeValues,
} from '@domain/enums/navigation-menu-item-link-type';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { statusTone } from '@shared/utils/status-tone';

/**
 * Label maps and chip variants shared by the CMS screens.
 *
 * The generated `*Labels` maps hold English fallbacks — the backend's
 * `label()` returns translation keys, not text — so every label is read from
 * the catalogue here, keyed by the enum's own integer value.
 */
export function cmsPageStatusLabels(i18n: I18nService): Record<number, string> {
  return Object.fromEntries(
    CmsPageStatusValues.map((value) => [value, i18n.instant(`cmsPages.statuses.${value}`)]),
  );
}

export function cmsPageStatusVariant(status: CmsPageStatus | null | undefined): StatusChipVariant {
  return statusTone(
    status,
    {
      positive: [CmsPageStatus.PUBLISHED],
      pending: [CmsPageStatus.DRAFT],
      inactive: [CmsPageStatus.ARCHIVED],
    },
    'inactive',
  );
}

export function contentBlockTypeLabels(i18n: I18nService): Record<number, string> {
  return Object.fromEntries(
    ContentBlockTypeValues.map((value) => [value, i18n.instant(`contentBlocks.types.${value}`)]),
  );
}

/**
 * HTML and Markdown are rendered as markup on the storefront; TEXT is not.
 * The chip says which, because it decides whether the editor's output is
 * interpreted or shown verbatim.
 */
export function contentBlockTypeVariant(
  type: ContentBlockType | null | undefined,
): StatusChipVariant {
  return type === ContentBlockType.TEXT ? 'muted' : 'neutral';
}

export function navigationLinkTypeLabels(i18n: I18nService): Record<number, string> {
  return Object.fromEntries(
    NavigationMenuItemLinkTypeValues.map((value) => [
      value,
      i18n.instant(`navigationMenus.linkTypes.${value}`),
    ]),
  );
}

/** The two locale-agnostic labels every active/inactive chip on this feature uses. */
export function activeLabels(i18n: I18nService): Record<string | number, string> {
  return {
    0: i18n.instant('status.inactive'),
    1: i18n.instant('status.active'),
  };
}

/**
 * A link type's icon, so a menu's structure reads at a glance: an internal
 * page, a category, an outbound URL, or a plain label with no destination.
 */
export function navigationLinkTypeIcon(
  type: NavigationMenuItemLinkType | null | undefined,
): string {
  switch (type) {
    case NavigationMenuItemLinkType.CMS_PAGE:
      return 'ri-file-text-line';
    case NavigationMenuItemLinkType.CATEGORY:
      return 'ri-price-tag-3-line';
    case NavigationMenuItemLinkType.EXTERNAL:
      return 'ri-external-link-line';
    default:
      return 'ri-subtract-line';
  }
}

/** How much of a block's content a list cell shows before it is cut off. */
export const CONTENT_EXCERPT_LENGTH = 120;

/**
 * A one-line, tag-free excerpt of a block's content.
 *
 * A block may hold HTML or Markdown, and a list cell renders text — so the
 * markup is stripped rather than interpreted. This is for display only; it is
 * never written back.
 */
export function contentExcerpt(content: string | null | undefined, fallback: string): string {
  const text = (content ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (text === '') {
    return fallback;
  }

  return text.length > CONTENT_EXCERPT_LENGTH
    ? `${text.slice(0, CONTENT_EXCERPT_LENGTH).trimEnd()}…`
    : text;
}
