import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { apiUrl } from '../../../../testing/api-url';
import { CohortApiService } from './cohort-api.service';
import { defaultMonths, monthQuery, parseSnapshot } from './cohort.model';

const id = '11111111-1111-4111-8111-111111111111';
describe('Monthly cohort API boundaries', () => {
  it('reads and queues generation with monthly dates only, then polls its retained state', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(CohortApiService),
      http = TestBed.inject(HttpTestingController),
      query = monthQuery('2026-01', '2026-02')!;
    api.read(query).subscribe();
    const read = http.expectOne(
      (r) => r.url === apiUrl('/reports/customer-cohorts') && r.params.get('from') === '2026-01-01',
    );
    expect(read.request.params.keys().sort()).toEqual(['from', 'period', 'to']);
    read.flush({
      data: { report_type: 'customer-cohorts', available: false, generation: null },
      success: true,
      statusCode: 200,
    });
    api.generate(query).subscribe();
    const generate = http.expectOne(apiUrl('/reports/customer-cohorts/generate'));
    expect(generate.request.body).toEqual({
      period: 'monthly',
      from: '2026-01-01',
      to: '2026-02-28',
    });
    generate.flush({
      data: { generation_id: id, status: 'failed' },
      success: true,
      statusCode: 202,
    });
    let status = '';
    api.generationStatus(id).subscribe((value) => (status = value));
    http
      .expectOne(apiUrl('/reports/customer-cohorts/generations/' + id))
      .flush({ data: { status: 'failed' }, success: true, statusCode: 200 });
    expect(status).toBe('failed');
    http.verify();
  });
  it('exports the same bounded window and downloads only the authenticated known API path', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(CohortApiService),
      http = TestBed.inject(HttpTestingController),
      query = monthQuery('2026-01', '2026-01')!;
    api.export(query).subscribe();
    const start = http.expectOne(apiUrl('/reports/customer-cohorts/export'));
    expect(start.request.body).toEqual(query);
    start.flush({ data: { job_id: id }, success: true, statusCode: 202 });
    api.exportStatus(id).subscribe();
    http.expectOne(apiUrl('/reports/exports/' + id)).flush({
      data: { status: 'ready', download_url: 'https://untrusted.example/private' },
      success: true,
      statusCode: 200,
    });
    api.download(id).subscribe();
    const download = http.expectOne(apiUrl('/reports/exports/' + id + '/download'));
    expect(download.request.responseType).toBe('blob');
    download.flush(new Blob(['{}']));
    http.verify();
    expect(() => api.download('https://untrusted.example/private')).toThrow();
  });
  it('validates real month boundaries, leap days and the twelve-month limit', () => {
    expect(monthQuery('2024-02', '2024-02')?.to).toBe('2024-02-29');
    expect(monthQuery('2026-02', '2026-02')?.to).toBe('2026-02-28');
    expect(monthQuery('2025-12', '2026-11')).not.toBeNull();
    expect(monthQuery('2025-11', '2026-11')).toBeNull();
    expect(monthQuery('2026-03', '2026-02')).toBeNull();
    expect(monthQuery('2026-13', '2026-13')).toBeNull();
    expect(defaultMonths(new Date('2026-11-19T00:00:00Z'))).toEqual({
      from: '2025-12',
      to: '2026-11',
    });
  });
  it('never presents a malformed payload as an empty successful snapshot', () => {
    expect(() => parseSnapshot(undefined, 'tenant')).toThrow();
    expect(() =>
      parseSnapshot(
        { report_type: 'customer-cohorts', available: true, definition_version: 2 },
        'tenant',
      ),
    ).toThrow();
  });
});
