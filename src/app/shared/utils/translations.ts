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
 * use this shape; the ones that serialize the Eloquent relation directly emit
 * {@link TranslationRows} instead. Use {@link readTranslationField} when a
 * resource can return either.
 */
export type TranslationMap<TFields extends object> = Partial<Record<string, TFields>>;

/**
 * The row-list shape emitted by resources that serialize the `translations`
 * relation as-is instead of calling `getTranslationsArray()` — for example
 * `Modules/Core`'s `ColorResource`, which returns `$this->translations`:
 *
 * ```json
 * [{ "id": 4, "color_id": 1, "locale": "en", "title": "Sunset" }]
 * ```
 */
export type TranslationRows<TFields extends object> = readonly (TFields & { locale: string })[];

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

/**
 * {@link translationField} for resources whose `translations` may arrive as
 * either a locale map or a row list, so a feature form does not need its own
 * shape-sniffing copy of this logic.
 */
export function readTranslationField<TFields extends object>(
  translations: TranslationMap<TFields> | TranslationRows<TFields> | null | undefined,
  locale: string,
  field: keyof TFields & string,
): string {
  if (Array.isArray(translations)) {
    const row = (translations as TranslationRows<TFields>).find(
      (entry) => entry.locale === locale,
    );
    const value = row?.[field];
    return typeof value === 'string' ? value : '';
  }

  return translationField(translations as TranslationMap<TFields>, locale, field);
}
