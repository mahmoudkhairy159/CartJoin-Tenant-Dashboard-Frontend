import { TranslationMap } from '@shared/utils/translations';

export interface TaxTranslationFields {
  name: string | null;
}

export type TaxTranslations = TranslationMap<TaxTranslationFields>;

/**
 * `TaxResource` — `Modules/Tax/App/resources/Admin/Tax/TaxResource.php`.
 *
 * `country_name` and `tenant_name` are `whenLoaded` projections of the eager
 * loads the controller declares in `indexWith()`/`showWith()`, so both index
 * and show carry them; they are absent (not null) on any response that did not
 * load the relation.
 *
 * `rate` is `DECIMAL(10,4)` and stays a **string** end-to-end — never
 * `parseFloat` it for arithmetic.
 */
export interface TaxListItem {
  id: number;
  tenant_id: number;
  tenant_name?: string | null;
  code: string;
  name: string;
  rate: string;
  country_id: number;
  country_name?: string | null;
  is_active: 0 | 1;
  created_at: string;
  updated_at: string | null;
  translations: TaxTranslations;
}

export interface TaxDetail extends TaxListItem {}

export interface TaxLocaleNames {
  en: { name: string };
  ar: { name: string };
}

export interface TaxPayload extends TaxLocaleNames {
  code: string;
  rate: string;
  country_id: number;
  is_active: 0 | 1;
}
