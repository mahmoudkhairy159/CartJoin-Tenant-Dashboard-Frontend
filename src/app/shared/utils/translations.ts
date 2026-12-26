/**
 * The platform's locale-keyed translation map, as emitted by Astrotomic's
 * `getTranslationsArray()`:
 *
 * ```json
 * { "en": { "name": "Downtown", "slug": "downtown" }, "ar": { "name": "…" } }
 * ```
 *
 * It is an **object keyed by locale**, not a list of rows — reading it with
 * `Array.prototype.find` throws. Most translatable resources on this surface
 * use this shape. Resources that serialize the Eloquent relation directly
 * return a list of rows instead.
 */
export type TranslationMap<TFields extends object> = Partial<Record<string, TFields>>;

/**
 * Reads one translated field for one locale, collapsing "no row for that
 * locale" and "row present but field null" to `''` so a reactive form control
 * always receives a string.
 */
export function translationField<TFields extends object>(
  translations: TranslationMap<TFields> | null | undefined,
  locale: string,
  field: keyof TFields & string,
): string {
  const value = translations?.[locale]?.[field];
  return typeof value === 'string' ? value : '';
}
