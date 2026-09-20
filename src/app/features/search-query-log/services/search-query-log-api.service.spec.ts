import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { isZeroResultQuery } from '@domain/models/search-query-log.model';
import { SearchQueryLogApiService } from './search-query-log-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('SearchQueryLogApiService', () => {
  let service: SearchQueryLogApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(SearchQueryLogApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the log with the two filters the controller keeps', () => {
    service.listRecords({ search: 'blue shoes', zeroResultsOnly: 1 }).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('search/query-log'));
    expect(request.request.params.get('search')).toBe('blue shoes');
    expect(request.request.params.get('zeroResultsOnly')).toBe('1');
    request.flush(page());
  });

  /**
   * The reason this spec exists: the controller reads `zeroResultsOnly` with
   * `$request->boolean(...)`, so a `0` narrows nothing — sending it would
   * imply a "had results" view the API cannot serve.
   */
  it('omits zeroResultsOnly entirely when it is not narrowing', () => {
    service.listRecords({ zeroResultsOnly: 0 }).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('search/query-log'));
    expect(request.request.params.has('zeroResultsOnly')).toBe(false);
    request.flush(page());
  });

  /**
   * The controller keeps `dateRange` only when it is an **array**, and
   * `SearchQueryLogFilter::dateRange()` then requires exactly two elements — so
   * a comma-joined scalar would be dropped twice over.
   */
  it('sends dateRange as the two-element array Laravel requires', () => {
    service.listRecords({ dateRange: ['2026-08-01', '2026-08-31'] }).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('search/query-log'));
    expect(request.request.params.get('dateRange[0]')).toBe('2026-08-01');
    expect(request.request.params.get('dateRange[1]')).toBe('2026-08-31');
    expect(request.request.params.has('dateRange')).toBe(false);
    request.flush(page());
  });

  it('omits dateRange entirely when no range is set', () => {
    service.listRecords({ search: 'x' }).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('search/query-log'));
    expect(request.request.params.has('dateRange[0]')).toBe(false);
    expect(request.request.params.has('dateRange[1]')).toBe(false);
    request.flush(page());
  });

  /**
   * `tenantId` is never sent — and not only because of the surface rule: the
   * controller answers 404 when a supplied one differs from the JWT's.
   */
  it('never names a tenant', () => {
    service.listRecords({ search: 'x' }).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('search/query-log'));
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });
});

describe('isZeroResultQuery', () => {
  /** Zero is a catalogue gap; null is "not reported" and must not read as zero. */
  it('is true only for a recorded count of zero', () => {
    expect(
      isZeroResultQuery({ id: 1, query: 'x', result_count: 0, filters: null, created_at: null }),
    ).toBe(true);
    expect(
      isZeroResultQuery({ id: 1, query: 'x', result_count: 3, filters: null, created_at: null }),
    ).toBe(false);
    expect(
      isZeroResultQuery({ id: 1, query: 'x', result_count: null, filters: null, created_at: null }),
    ).toBe(false);
  });
});

function page() {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: [],
      pagination: { total: 0, per_page: 15, current_page: 1, last_page: 1, from: null, to: null },
    },
  };
}
