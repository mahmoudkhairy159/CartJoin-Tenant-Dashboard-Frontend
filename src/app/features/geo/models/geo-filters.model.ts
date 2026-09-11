import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * The geo index filters, one declaration per level.
 *
 * The whitelists differ per level and are narrow — `CountryController`,
 * `StateController` and `CityController` each pass a different `only([...])`
 * list to the service, and `tucker-eric/eloquentfilter` silently drops any key
 * with no matching method. A control bound to an unbacked key looks like it
 * works and filters nothing, so nothing beyond what the corresponding
 * `*Filter` class implements is declared here.
 *
 * Notably absent: a `code` filter on countries. `documentation/modules/area.md`
 * advertises one; `CountryFilter` implements only `search` (which already
 * matches `code`), `isActive` and `currencyId`. The code wins.
 *
 * `search` comes from the shared base query at every level.
 */
export interface CountryFilters {
  isActive: 0 | 1;
  currencyId: number;
}

export interface StateFilters {
  isActive: 0 | 1;
  countryId: number;
}

export interface CityFilters {
  isActive: 0 | 1;
  countryId: number;
  stateId: number;
}

export const COUNTRY_FILTER_SPEC: FilterSpec<CountryFilters> = {
  isActive: zeroOrOneQueryValue,
  currencyId: positiveIntegerQueryValue,
};

export const STATE_FILTER_SPEC: FilterSpec<StateFilters> = {
  isActive: zeroOrOneQueryValue,
  countryId: positiveIntegerQueryValue,
};

export const CITY_FILTER_SPEC: FilterSpec<CityFilters> = {
  isActive: zeroOrOneQueryValue,
  countryId: positiveIntegerQueryValue,
  stateId: positiveIntegerQueryValue,
};

/**
 * Any one of the three levels' filter declarations.
 *
 * The screens are written once and read their spec from the level config, so
 * they need a type that admits all three. The list controller only iterates the
 * spec's own keys, which is exactly what this union guarantees.
 */
export type GeoFilterSpec =
  | FilterSpec<CountryFilters>
  | FilterSpec<StateFilters>
  | FilterSpec<CityFilters>;

/** The widest of the three filter sets; the shared screens work in these terms. */
export type GeoFilters = CountryFilters & CityFilters;
export type GeoListQuery = ListQuery<GeoFilters>;

export type CountryListQuery = ListQuery<CountryFilters>;
export type StateListQuery = ListQuery<StateFilters>;
export type CityListQuery = ListQuery<CityFilters>;

/**
 * The only sort fields the platform honours on these three lists.
 *
 * None of the Area controllers overrides `indexSortableColumns()`, so
 * `BaseController`'s default whitelist applies and anything else silently falls
 * back to `created_at desc`. Sorting by name, code or phone code is therefore
 * never offered.
 */
export const GEO_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;
