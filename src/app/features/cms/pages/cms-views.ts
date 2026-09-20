import { I18nService } from '@core/i18n/i18n.service';
import { CmsPageStatus, CmsPageStatusValues } from '@domain/enums/cms-page-status';
import { ContentBlockType, ContentBlockTypeValues } from '@domain/enums/content-block-type';
import {
  NavigationMenuItemLinkType,
  NavigationMenuItemLinkTypeValues,
} from '@domain/enums/navigation-menu-item-link-type';
import { DetailTabDescriptor } from '@shared/components/detail-tabs/detail-tabs.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { statusTone } from '@shared/utils/status-tone';
import { TranslationMap } from '@shared/utils/translations';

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

/**
 * The Overview tab every CMS detail screen opens on, as the repo's
 * relationship-navigation rule requires.
 *
 * None of the three resources has a related-list tab to follow it. Nothing in
 * `Modules/Cms/App/Filters/*.php` accepts a `cmsPageId`, a `contentBlockId` or
 * a `navigationMenuId`, and no other module's filter accepts one either — so a
 * "menus linking to this page" tab would have to be built on a query parameter
 * that does not exist. Recorded here rather than shipped as a guess.
 */
export const CMS_OVERVIEW_TAB: DetailTabDescriptor = {
  id: 'overview',
  labelKey: 'relationships.overview',
  icon: 'ri-information-line',
};

/**
 * The locales a CMS detail screen can render a tab for — the two the platform
 * ships, matching `public/i18n/{en,ar}.json`.
 *
 * They are declared statically rather than generated, because
 * `app-detail-tabs` resolves its panels through a **content query**
 * (`contentChildren(DetailTabContentDirective)`) and a template declared inside
 * a control-flow block is not reliably visible to one. A third platform locale
 * therefore means one more `ng-template` per detail screen — cheap and
 * explicit, rather than a tab that silently renders empty.
 */
export const CMS_SUPPORTED_LOCALES: readonly string[] = ['en', 'ar'];

/** One per-locale tab, paired with the locale it renders. */
export interface CmsLocaleTab extends DetailTabDescriptor {
  locale: string;
}

/**
 * Builds one tab per locale the record's `translations` bundle actually
 * carries.
 *
 * Driven by the payload's own keys rather than by a fixed pair, because the
 * bundle is `$translatedAttributes` × whatever rows exist
 * (`getTranslationsArray()`): a page authored only in Arabic must not be given
 * an empty English tab. The tabs exist at all because the top-level
 * `title`/`content`/`name` fields are **current-request-locale** values
 * resolved by astrotomic — an operator running the UI in English would
 * otherwise never see the Arabic body they are about to publish.
 *
 * `en` is pinned first and `ar` second so tab order is stable across records.
 */
export function cmsLocaleTabs<TFields extends object>(
  translations: TranslationMap<TFields> | null | undefined,
  labelPrefix: string,
): readonly CmsLocaleTab[] {
  return Object.keys(translations ?? {})
    .filter((locale) => CMS_SUPPORTED_LOCALES.includes(locale))
    .sort(byPreferredLocale)
    .map((locale) => ({
      id: `locale-${locale}`,
      labelKey: `${labelPrefix}${locale}`,
      icon: 'ri-translate-2',
      locale,
    }));
}

/** `rtl` for the RTL scripts the platform can carry; `ar` is the one it ships. */
export function localeDirection(locale: string): 'ltr' | 'rtl' {
  const base = (locale || '').toLowerCase().split(/[-_]/)[0] ?? '';
  return RTL_LANGUAGES.has(base) ? 'rtl' : 'ltr';
}

const LOCALE_ORDER: readonly string[] = ['en', 'ar'];
const RTL_LANGUAGES = new Set(['ar', 'he', 'fa', 'ur']);

function byPreferredLocale(left: string, right: string): number {
  const leftRank = LOCALE_ORDER.indexOf(left);
  const rightRank = LOCALE_ORDER.indexOf(right);

  if (leftRank === -1 && rightRank === -1) {
    return 0;
  }
  if (leftRank === -1) {
    return 1;
  }
  if (rightRank === -1) {
    return -1;
  }
  return leftRank - rightRank;
}
