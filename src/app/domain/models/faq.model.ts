/**
 * FAQs — `Modules/Faqs`.
 *
 * Two translatable resources with the shape this surface uses everywhere else:
 * `{locale}.field` on the way in, a `translations` bundle on the way out, and
 * a `0 | 1` `is_active` tinyint.
 *
 * The one thing worth stating: **`is_active` is `required` on both create and
 * update**, not `sometimes` — omitting it is a 422, so the form always sends
 * it rather than leaving it out when unchanged.
 */

export interface FaqTranslation {
  question?: string | null;
  answer?: string | null;
  /** Categories translate a name, FAQs a question and answer. */
  name?: string | null;
  slug?: string | null;
}

/** A FAQ row. `question` and `answer` are the **current locale's** values. */
export interface Faq {
  id: number;
  faq_category_id: number | null;
  faq_category?: { id: number; name: string | null } | null;
  question: string | null;
  answer: string | null;
  sort_order: number | null;
  is_active: number | null;
  translations: Record<string, FaqTranslation> | null;
  translation_status?: { en: boolean; ar: boolean };
  created_at: string | null;
  updated_at: string | null;
}

export interface FaqCategory {
  id: number;
  name: string | null;
  /** Derived server-side from the name; never submitted. */
  slug: string | null;
  sort_order: number | null;
  is_active: number | null;
  is_general?: boolean;
  /** Present only when the list was asked to count them. */
  faqs_count?: number;
  translations: Record<string, FaqTranslation> | null;
  translation_status?: { en: boolean; ar: boolean };
  created_at: string | null;
  updated_at: string | null;
}

/**
 * `StoreFaqRequest` / `UpdateFaqRequest`.
 *
 * Both locales are required: the rules loop over every supported language and
 * mark `question` and `answer` `required`, so a half-translated FAQ is a 422.
 */
export interface FaqPayload {
  faq_category_id?: number | null;
  sort_order?: number | null;
  is_active: 0 | 1;
  en: { question: string; answer: string };
  ar: { question: string; answer: string };
}

export interface FaqCategoryPayload {
  sort_order?: number | null;
  is_active: 0 | 1;
  en: { name: string };
  ar: { name: string };
}

/**
 * `PUT /faqs/reorder` — the complete ordered list of ids.
 *
 * Every id must exist **and belong to the acting tenant** (`Rule::exists`
 * scoped by `tenant_id`), and `distinct` rejects a repeat, because a repeated
 * id would claim two positions in the order it defines.
 */
export interface FaqReorderPayload {
  ids: readonly number[];
}

export const FAQ_QUESTION_MAX_LENGTH = 500;
export const FAQ_CATEGORY_NAME_MAX_LENGTH = 255;
/** `sort_order` is `min:1` here, not `min:0` as elsewhere on this surface. */
export const FAQ_SORT_ORDER_MIN = 1;

/** Reads a translation bundle's value for one locale, without assuming it exists. */
export function faqTranslation(
  translations: Record<string, FaqTranslation> | null | undefined,
  locale: string,
): FaqTranslation {
  return translations?.[locale] ?? {};
}
