import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { CitiesApiService } from './cities-api.service';
import { CountriesApiService } from './countries-api.service';
import { StatesApiService } from './states-api.service';
import { apiUrl } from '../../../../testing/api-url';

/**
 * These assertions exist because the tenant geo contract differs from the
 * platform admin one this feature was ported from, in two ways that fail
 * **silently**:
 *
 * - there is no `list-dropdown` route, so a picker that called one got a 404;
 * - the index whitelisted only `search`, so the parent filter never reached
 *   `CityFilter`/`StateFilter` and the "filtered" list came back whole. The
 *   whitelist now forwards `countryId` and `stateId`, camelCase like every
 *   other filter on this guard.
 */
describe('geo API services', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('feeds a country picker from the index, not from list-dropdown', () => {
    TestBed.inject(CountriesApiService).dropdown({ search: 'eg', per_page: 100 }).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('area/countries'));
    expect(request.request.params.get('search')).toBe('eg');
    expect(request.request.params.get('per_page')).toBe('100');
    request.flush(page([{ id: 1, name: 'Egypt' }]));
  });

  it('narrows a state feed with the camelCase parent key the API reads', () => {
    TestBed.inject(StatesApiService).dropdown({ countryId: 12 }).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('area/states'));
    expect(request.request.params.get('countryId')).toBe('12');
    expect(request.request.params.has('country_id')).toBe(false);
    request.flush(page([{ id: 5, name: 'Cairo' }]));
  });

  it('narrows a city feed by state, and projects rows onto options', () => {
    let options: readonly { id: number; name: string }[] = [];
    TestBed.inject(CitiesApiService)
      .dropdown({ stateId: 5 })
      .subscribe((result) => {
        options = result?.items ?? [];
      });

    const request = http.expectOne((r) => r.url === apiUrl('area/cities'));
    expect(request.request.params.get('stateId')).toBe('5');
    request.flush(page([{ id: 9, name: 'Nasr City', country_id: 1, state_id: 5 }]));

    expect(options).toEqual([{ id: 9, name: 'Nasr City' }]);
  });

  /** `GeoReadController` pins `isActive => 1`; sending it would be noise. */
  it('never sends isActive, which the API pins itself', () => {
    TestBed.inject(StatesApiService).listRecords({ countryId: 12, search: 'a' }).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('area/states'));
    expect(request.request.params.has('isActive')).toBe(false);
    expect(request.request.params.get('countryId')).toBe('12');
    request.flush(page([]));
  });

  /** Read-only surface: the inherited writes and exports are disabled. */
  it('exposes no write, export or list-dropdown method', () => {
    const countries = TestBed.inject(CountriesApiService);

    expect(countries.create).toBeUndefined();
    expect(countries.update).toBeUndefined();
    expect(countries.destroy).toBeUndefined();
    expect(countries.toggleActive).toBeUndefined();
    expect(countries.listDropdown).toBeUndefined();
    expect(countries.downloadSyncExport).toBeUndefined();
    expect(countries.startExport).toBeUndefined();
  });
});

function page(items: readonly Record<string, unknown>[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: {
        total: items.length,
        per_page: 100,
        current_page: 1,
        last_page: 1,
        from: 1,
        to: items.length,
      },
    },
  };
}
