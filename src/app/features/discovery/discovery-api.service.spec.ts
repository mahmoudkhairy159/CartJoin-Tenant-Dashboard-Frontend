import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { apiUrl } from '../../../testing/api-url';
import { DiscoveryApiService } from './discovery-api.service';
describe('Tenant discovery publication contract', () => {
  it('sends only an explicit choice and HTTPS domain; the tenant is resolved by the server', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(DiscoveryApiService);
    const http = TestBed.inject(HttpTestingController);
    api.store(false, 'https://shop.example.test').subscribe();
    const request = http.expectOne(apiUrl('/discovery/store'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      opted_in: false,
      storefront_url: 'https://shop.example.test',
    });
    expect(request.request.body).not.toHaveProperty('tenant_id');
    request.flush({
      success: true,
      statusCode: 200,
      data: { store: null, offers: [], pagination: { current_page: 1, last_page: 1 } },
    });
    http.verify();
  });
  it('uses server product pages and submits only the selected product reference', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(DiscoveryApiService);
    const http = TestBed.inject(HttpTestingController);
    api.catalog('lamp', 2).subscribe();
    const picker = http.expectOne(
      (r) =>
        r.url === apiUrl('/discovery/catalog') &&
        r.params.get('page') === '2' &&
        r.params.get('search') === 'lamp',
    );
    picker.flush({
      success: true,
      statusCode: 200,
      data: { data: [], pagination: { current_page: 2, last_page: 2 } },
    });
    api.offer(17, true).subscribe();
    const submit = http.expectOne(apiUrl('/discovery/offers/17'));
    expect(submit.request.body).toEqual({ opted_in: true });
    submit.flush({
      success: true,
      statusCode: 200,
      data: { store: null, offers: [], pagination: { current_page: 1, last_page: 1 } },
    });
    http.verify();
  });
});
