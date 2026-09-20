import { DetailTabDescriptor } from '@shared/components/detail-tabs/detail-tabs.component';
import { TranslationMap } from '@shared/utils/translations';

/**
 * Shared tab scaffolding for the two FAQ detail screens.
 *
 * Kept here rather than imported from the CMS feature: the two features only
 * happen to need the same shape, and a cross-feature import of a page helper
 * would couple their release cycles for forty lines.
 */

/** The Overview tab every FAQ detail screen opens on. */
export const FAQ_OVERVIEW_TAB: DetailTabDescriptor = {
  id: 'overview',
  labelKey: 'relationships.overview',
  icon: 'ri-information-line',
};

/**
 * The locales a FAQ detail screen can render a tab for — the two the platform
 * ships.
 *
 * Declared statically rather than generated because `app-detail-tabs` resolves
 * its panels through a **content query**
 * (`contentChildren(DetailTabContentDirective)`), and a template declared
 * inside a control-flow block is not reliably visible to one.
 */
export const FAQ_SUPPORTED_LOCALES: readonly string[] = ['en', 'ar'];

/** One per-locale tab, paired with the locale it renders. */
export interface FaqLocaleTab extends DetailTabDescriptor {
  locale: string;
}

/**
 * Builds one tab per locale the record's `translations` bundle actually
 * carries, because the top-level `question`/`answer`/`name` fields are the
 * **current-request-locale** values resolved by astrotomic — an operator
 * running the UI in English would otherwise never see the Arabic answer.
 *
 * `en` is pinned first and `ar` second so tab order is stable across records.
 */
export function faqLocaleTabs<TFields extends object>(
  translations: TranslationMap<TFields> | null | undefined,
  labelPrefix: string,
): readonly FaqLocaleTab[] {
  return Object.keys(translations ?? {})
    .filter((locale) => FAQ_SUPPORTED_LOCALES.includes(locale))
    .sort(byPreferredLocale)
    .map((locale) => ({
      id: `locale-${locale}`,
      labelKey: `${labelPrefix}${locale}`,
      icon: 'ri-translate-2',
      locale,
    }));
}

/** `rtl` for the RTL scripts the platform can carry; `ar` is the one it ships. */
export function faqLocaleDirection(locale: string): 'ltr' | 'rtl' {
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
