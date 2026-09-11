import { TranslationMap } from '@shared/utils/translations';

export interface CurrencyTranslationFields {
  name: string | null;
}

export type CurrencyTranslations = TranslationMap<CurrencyTranslationFields>;

export interface CurrencyTranslationRow {
  id?: number;
  currency_id?: number;
  locale: string;
  name: string | null;
}

export interface CurrencyListItem {
  id: number;
  name: string;
  code: string;
  symbol: string | null;
  exchange_rate: string | null;
  is_active: 0 | 1;
  created_at: string;
  updated_at: string;
}

export interface CurrencyAdminRelation {
  id?: number;
  name?: string | null;
  username?: string | null;
  email?: string | null;
}

export interface CurrencyDetail extends CurrencyListItem {
  translations: CurrencyTranslations | readonly CurrencyTranslationRow[];
  created_by: number | null;
  updated_by: number | null;
  created_by_admin?: CurrencyAdminRelation | null;
  updated_by_admin?: CurrencyAdminRelation | null;
}

export interface CurrencyLocaleNames {
  en: { name: string };
  ar: { name: string };
}

export interface CurrencyPayload extends CurrencyLocaleNames {
  code: string;
  symbol: string | null;
  exchange_rate: string | null;
  is_active: 0 | 1;
}

