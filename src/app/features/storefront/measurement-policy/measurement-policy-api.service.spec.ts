import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { apiUrl } from '../../../../testing/api-url';
import { MeasurementPolicyApiService } from './measurement-policy-api.service';
const p = {
  scope_key: 'a'.repeat(64),
  enabled: false,
  notice_version: 1,
  notice: { en: 'Notice', ar: 'إشعار' },
  journey_seconds: 86400,
};
describe('Tenant measurement policy contract', () => {
  it('uses only enabled and optimistic notice version without client tenant scope', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(MeasurementPolicyApiService),
      http = TestBed.inject(HttpTestingController);
    api.read().subscribe();
    const get = http.expectOne(apiUrl('/storefront/measurement/policy'));
    expect(get.request.params.keys()).toEqual([]);
    get.flush({ data: p, success: true, statusCode: 200 });
    api.save(true, 1).subscribe();
    const put = http.expectOne(apiUrl('/storefront/measurement/policy'));
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ enabled: true, expected_version: 1 });
    expect(put.request.headers.has('X-Tenant-ID')).toBe(false);
    put.flush({ data: { ...p, enabled: true, notice_version: 2 }, success: true, statusCode: 200 });
    http.verify();
  });
});
