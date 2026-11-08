import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { flattenConfigs } from '@domain/models/reference-data.model';
import { ReferenceDataApiService } from './reference-data-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('ReferenceDataApiService', () => {
  let service: ReferenceDataApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ReferenceDataApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** Both list endpoints default to ten rows, so a size is always sent. */
  it('always sends a page size for colours and tags', () => {
    service.colors().subscribe();
    const colors = http.expectOne((r) => r.url === apiUrl('colors'));
    expect(colors.request.params.get('per_page')).toBe('50');
    expect(colors.request.params.has('tenantId')).toBe(false);
    colors.flush(page());

    service.tags({ search: 'sale' }).subscribe();
    const tags = http.expectOne((r) => r.url === apiUrl('tags'));
    expect(tags.request.params.get('per_page')).toBe('50');
    expect(tags.request.params.get('search')).toBe('sale');
    // `isActive` is merged in server-side, so sending it would be noise.
    expect(tags.request.params.has('isActive')).toBe(false);
    tags.flush(page());
  });

  /** The configs route answers a section map, not a paginated list. */
  it('reads configs as an unpaginated payload', () => {
    service.configs().subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('configs'));
    expect(request.request.params.has('per_page')).toBe(false);
    request.flush({ success: true, statusCode: 200, data: { general: { site_name: 'Shop' } } });
  });
});

describe('flattenConfigs', () => {
  it('keeps the metadata and value together for each platform setting', () => {
    expect(
      flattenConfigs({
        phone_login: { type: 'boolean', value: 0, display_name: 'Phone login' },
        title: { type: 'string', value: null },
      }),
    ).toEqual([
      { path: 'phone_login', type: 'boolean', value: '0', label: 'Phone login' },
      { path: 'title', type: 'string', value: '', label: 'title' },
    ]);
  });

  /**
   * The reason this helper exists: the payload is grouped by section and its
   * depth is the repository's business, so it is flattened rather than assumed
   * to be one level of key/value.
   */
  it('flattens a nested section map to dotted paths', () => {
    expect(
      flattenConfigs({
        general: { site_name: 'Shop', support: { email: 'a@b.co' } },
        mobile: { min_version: 3 },
      }),
    ).toEqual([
      { path: 'general.site_name', value: 'Shop' },
      { path: 'general.support.email', value: 'a@b.co' },
      { path: 'mobile.min_version', value: '3' },
    ]);
  });

  it('indexes array entries rather than dropping them', () => {
    expect(flattenConfigs({ contacts: { phones: ['1', '2'] } })).toEqual([
      { path: 'contacts.phones[0]', value: '1' },
      { path: 'contacts.phones[1]', value: '2' },
    ]);
  });

  it('skips null and undefined instead of printing them', () => {
    expect(flattenConfigs({ a: null, b: undefined, c: false })).toEqual([
      { path: 'c', value: 'false' },
    ]);
    expect(flattenConfigs(null)).toEqual([]);
  });
});

function page() {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: [],
      pagination: { total: 0, per_page: 50, current_page: 1, last_page: 1, from: null, to: null },
    },
  };
}
