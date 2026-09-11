import { TranslationMap } from '@shared/utils/translations';
import { CurrencyListItem } from './currency.model';

/** One locale's geography text. Every level translates exactly `name`. */
export interface GeoTranslationFields {
  name: string | null;
}

/**
 * `{"en": {"name": …}, "ar": {"name": …}}`.
 *
 * A locale-keyed **object**, not a list — Astrotomic's `getTranslationsArray()`
 * shape, the same one branches and tenants already use. Read it with
 * `translationField()`, never `Array.find`.
 */
export type GeoTranslations = TranslationMap<GeoTranslationFields>;

/**
 * The three levels of the geography tree, in descending order. Used as a key
 * for cache buckets and to express "this level and everything under it".
 */
export const GEO_LEVELS = ['country', 'state', 'city'] as const;
export type GeoLevel = (typeof GEO_LEVELS)[number];

// ---------------------------------------------------------------------------
// Country
// ---------------------------------------------------------------------------

/**
 * One row of `GET /area/countries`.
 *
 * `CountryController::indexSelected()` selects only
 * `id, code, phone_code, currency_id, is_active, created_at`, so the `longitude`,
 * `latitude` and `updated_at` keys the resource declares serialize as `null` on
 * every list row. They are omitted from this type entirely — see {@link Country}
 * — so no list component can read a permanent null by accident.
 */
export interface CountryListItem {
  id: number;
  currencyId: number | null;
  code: string;
  phone_code: string | null;
  timezone: string | null;
  /** Resolved for the request's `Accept-Language`. */
  name: string;
  currency?: CurrencyListItem | null;
  is_active: 0 | 1;
  created_at: string;
  translations: GeoTranslations;
}

/** `GET /area/countries/{country}` — no column select, so the full record. */
export interface Country extends CountryListItem {
  /**
   * `DECIMAL(10,7)` serialized as a **string** (`"46.6753000"`). Validated as a
   * string on write too: a JSON number is rejected. Never `parseFloat` it for
   * round-tripping — the same discipline money gets.
   */
  longitude: string | null;
  latitude: string | null;
  updated_at: string;
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

export interface StateListItem {
  id: number;
  country_id: number;
  /**
   * Emitted behind `whenLoaded('country')`. The admin controller eager-loads
   * `country` on both index and show, so it is present on both — but it is
   * declared optional because the same resource class serves feeds that do not
   * load the relation.
   */
  country_name?: string;
  code: string | null;
  name: string;
  is_active: 0 | 1;
  created_at: string;
  translations: GeoTranslations;
}

export interface State extends StateListItem {
  longitude: string | null;
  latitude: string | null;
  updated_at: string;
}

// ---------------------------------------------------------------------------
// City
// ---------------------------------------------------------------------------

/**
 * Cities are the one level whose index select keeps the coordinates
 * (`CityController::indexSelected()`), so they are declared here rather than on
 * the detail type. `updated_at` is still absent from the select.
 */
export interface CityListItem {
  id: number;
  country_id: number;
  state_id: number;
  country_name?: string;
  state_name?: string;
  longitude: string | null;
  latitude: string | null;
  name: string;
  is_active: 0 | 1;
  created_at: string;
  translations: GeoTranslations;
}

export interface City extends CityListItem {
  updated_at: string;
}

// ---------------------------------------------------------------------------
// Write payloads
// ---------------------------------------------------------------------------

/** `{locale}.name`, required for every supported locale at every level. */
export interface GeoLocaleNames {
  en: { name: string };
  ar: { name: string };
}

/**
 * Create and update take **identical** bodies at every level: no rule anywhere
 * in the Area module is `sometimes`, so `PUT` is a full replacement and every
 * required field must be resent. One payload type each, not two.
 */
export interface CountryPayload extends GeoLocaleNames {
  code: string;
  phone_code: string;
  timezone: string;
  currency_id: number;
  longitude: string;
  latitude: string;
  is_active: 0 | 1;
}

export interface StatePayload extends GeoLocaleNames {
  country_id: number;
  /** The only optional field in the whole feature (`['nullable']`). */
  code: string | null;
  longitude: string;
  latitude: string;
  is_active: 0 | 1;
}

export interface CityPayload extends GeoLocaleNames {
  country_id: number;
  state_id: number;
  longitude: string;
  latitude: string;
  is_active: 0 | 1;
}

// ---------------------------------------------------------------------------
// Address geography (consuming screens)
// ---------------------------------------------------------------------------

/**
 * The resolved names the platform now reports alongside an address's geography
 * ids, so a screen renders "Egypt / Cairo Governorate / Cairo" without a lookup
 * request per identifier.
 *
 * Every key is optional and nullable: the resources emit them behind
 * `whenLoaded()`, and a loaded-but-empty relation yields `null`. Treat an
 * absent or null name as "not set" and render the screen's empty placeholder —
 * never an error, and never the raw id.
 */
export interface AddressGeoNames {
  country_name?: string | null;
  state_name?: string | null;
  city_name?: string | null;
}
