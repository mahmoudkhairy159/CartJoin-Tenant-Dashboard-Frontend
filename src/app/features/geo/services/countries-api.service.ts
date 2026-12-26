import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { CurrencyListItem } from '@domain/models/currency.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { Country, CountryListItem } from '@domain/models/geo.model';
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
 * `/area/countries` — index + show only, per
 * `Modules/Area/routes/tenant-api.php`.
 *
 * Filters: `search` (matches the translated name **or** the code) and
 * `currencyId`. `isActive` is **not** sent: `GeoReadController::index`
 * pins it to `1`, so this surface only ever sees active countries. There is no
 * `code` filter despite `documentation/modules/area.md` claiming one —
 * `CountryFilter` implements no such method, and an unbacked filter key is
 * silently dropped rather than rejected.
 */
@Injectable({ providedIn: 'root' })
export class CountriesApiService extends GeoApiService<Country, CountryListItem, CountryListQuery> {
  constructor() {
    super(inject(ApiClient), 'area/countries');
  }

  protected override filterParams(query: CountryListQuery): Record<string, QueryParamValue> {
    return { currencyId: query.currencyId };
  }

  protected override toOption(row: CountryListItem): DropdownOption {
    return { id: row.id, name: row.name };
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

  override show(
    id: number,
    options: { context?: HttpContext } = {},
  ): Observable<Country | undefined> {
    return this.api
      .get<RawCountry>(`${this.resourcePath}/${id}`, options)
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
