import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { CurrencyListItem } from '@domain/models/currency.model';
import { Country, CountryListItem, CountryPayload } from '@domain/models/geo.model';
import { CountryListQuery } from '../models/geo-filters.model';
import { GeoApiService } from './geo-api.service';
import { geoBaseParams } from './geo-query.util';

type RawCountryListItem = Omit<CountryListItem, 'currencyId' | 'currency'> & {
  currency_id?: number | null;
  currency?: CurrencyListItem | null;
};

type RawCountry = Omit<Country, 'currencyId' | 'currency'> & {
  currency_id?: number | null;
  currency?: CurrencyListItem | null;
};

/**
 * `/area/countries` — verified against `Modules/Area/routes/tenant-api.php:21-24` (index + show only — the tenant surface is read-only).
 *
 * Filters: `search` (matches the translated name **or** the code), `isActive`
 * and `currencyId`. There is no `code` filter despite
 * `documentation/modules/area.md` claiming one — `CountryFilter` implements no
 * such method, and an unbacked filter key is silently dropped rather than
 * rejected.
 */
@Injectable({ providedIn: 'root' })
export class CountriesApiService extends GeoApiService<
  Country,
  CountryListItem,
  CountryListQuery,
  CountryPayload
> {
  constructor(api: ApiClient) {
    super(api, 'area/countries');
  }

  protected override filterParams(query: CountryListQuery): Record<string, QueryParamValue> {
    return { isActive: query.isActive, currencyId: query.currencyId };
  }

  override listRecords(
    query: CountryListQuery = {},
  ): Observable<Paginated<CountryListItem> | undefined> {
    return this.api
      .get<Paginated<RawCountryListItem>>(this.resourcePath, {
        params: toQueryParams({ ...geoBaseParams(query), ...this.filterParams(query) }),
      })
      .pipe(map((page) => mapCountryPage(page)));
  }

  override show(id: number): Observable<Country | undefined> {
    return this.api
      .get<RawCountry>(`${this.resourcePath}/${id}`)
      .pipe(map((country) => (country ? mapCountry(country) : undefined)));
  }
}

function mapCountryPage(
  page: Paginated<RawCountryListItem> | undefined,
): Paginated<CountryListItem> | undefined {
  return page ? { ...page, items: page.items.map(mapCountryListItem) } : undefined;
}

function mapCountryListItem(country: RawCountryListItem): CountryListItem {
  const { currency_id, ...rest } = country;
  return {
    ...rest,
    currencyId: currency_id ?? null,
    currency: rest.currency ?? null,
  };
}

function mapCountry(country: RawCountry): Country {
  return mapCountryListItem(country) as Country;
}
