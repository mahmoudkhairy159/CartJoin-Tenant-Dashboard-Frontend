import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import {
  REPORT_TYPES,
  isReportType,
  isTerminalReportExportStatus,
  isValidReportRange,
  splitReportData,
} from '@domain/models/report.model';
import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { ReportsApiService } from './reports-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('ReportsApiService', () => {
  let service: ReportsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ReportsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads a report by type with its period, and no tenant scope', () => {
    service
      .read('revenue', { period: 'monthly', from: '2026-08-01', to: '2026-08-31' })
      .subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('reports/revenue'));
    expect(request.request.params.get('period')).toBe('monthly');
    expect(request.request.params.get('from')).toBe('2026-08-01');
    expect(request.request.params.get('to')).toBe('2026-08-31');
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush({
      success: true,
      statusCode: 200,
      data: { report_type: 'revenue', available: true, data: { paid_total: '120.00' } },
    });
  });

  /**
   * The reason this spec exists: an ungenerated report is a **200** carrying
   * `available: false`, so a caller must branch on the flag rather than on the
   * HTTP status.
   */
  it('surfaces an ungenerated report as a successful, unavailable payload', () => {
    let payload: { available: boolean; reason?: string } | undefined;
    service
      .read('profit', { period: 'daily', from: '2026-09-12', to: '2026-09-12' })
      .subscribe((result) => {
        payload = result;
      });

    http
      .expectOne((r) => r.url === apiUrl('reports/profit'))
      .flush({
        success: true,
        statusCode: 200,
        data: { report_type: 'profit', available: false, reason: 'not_yet_available' },
      });

    expect(payload?.available).toBe(false);
    expect(payload?.reason).toBe('not_yet_available');
  });

  it('queues an export with the same period and polls the job in the background', () => {
    service
      .startExport('orders', { period: 'weekly', from: '2026-09-07', to: '2026-09-13' })
      .subscribe();

    const queued = http.expectOne((r) => r.url === apiUrl('reports/orders/export'));
    expect(queued.request.method).toBe('POST');
    expect(queued.request.params.get('period')).toBe('weekly');
    expect(queued.request.params.has('tenantId')).toBe(false);
    expect(queued.request.headers.has('X-Tenant-ID')).toBe(false);
    queued.flush({ success: true, statusCode: 200, data: { job_id: 'job-1' } });

    service.exportStatus('job-1').subscribe();
    const poll = http.expectOne((r) => r.url === apiUrl('reports/exports/job-1'));
    // Repeated polls must not drive the app-wide loading bar.
    expect(poll.request.context.get(SKIP_GLOBAL_LOADING)).toBe(true);
    poll.flush({
      success: true,
      statusCode: 200,
      data: { status: 'ready', expires_at: '2026-11-20T10:00:00+00:00' },
    });
  });

  /**
   * The durable contract has no `download_url`: the private artifact streams
   * from the fixed authenticated path composed from the job id, guarded by the
   * same `tenant-api` middleware — never from a URL a payload names.
   */
  it('downloads the artifact by job id on the fixed authenticated path only', () => {
    const jobId = '11111111-1111-4111-8111-111111111111';
    let blob: Blob | undefined;
    service.download(jobId).subscribe((value) => (blob = value));

    const request = http.expectOne((r) => r.url === apiUrl(`reports/exports/${jobId}/download`));
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(new Blob(['{}'], { type: 'application/json' }));

    expect(blob).toBeInstanceOf(Blob);
    expect(() => service.download('https://evil.example/private.json')).toThrow();
    expect(() => service.download('not-a-uuid')).toThrow();
    http.expectNone((r) => !r.url.includes('/download'));
  });
});

describe('report model', () => {
  /** The ten generator keys, carried client-side because nothing exposes them. */
  it('carries the ten report types', () => {
    expect(REPORT_TYPES).toHaveLength(10);
    expect(isReportType('revenue')).toBe(true);
    expect(isReportType('nonsense')).toBe(false);
  });

  /** This module's own vocabulary: `ready`, not `COMPLETED`. */
  it('recognises only its own terminal statuses', () => {
    expect(isTerminalReportExportStatus('ready')).toBe(true);
    expect(isTerminalReportExportStatus('failed')).toBe(true);
    expect(isTerminalReportExportStatus('processing')).toBe(false);
    expect(isTerminalReportExportStatus('COMPLETED')).toBe(false);
  });

  /** `abort_unless` answers a bare 422, so the rules are checked client-side. */
  it('validates the period the way the backend does', () => {
    expect(isValidReportRange('2026-09-01', '2026-09-30')).toBe(true);
    expect(isValidReportRange('2026-09-30', '2026-09-01')).toBe(false);
    expect(isValidReportRange('2026-9-1', '2026-09-30')).toBe(false);
    expect(isValidReportRange('', '')).toBe(false);
  });

  /**
   * The payload shape differs per type and is undocumented, so it is split
   * into what can be rendered honestly rather than assumed.
   */
  it('splits a payload into metrics, tables and the rest', () => {
    const { metrics, tables, rest } = splitReportData({
      paid_total: '120.00',
      payment_count: 3,
      by_gateway: [
        { gateway: 'stripe', total: '100.00' },
        { gateway: 'cod', count: 1 },
      ],
      nested: { a: { b: 1 } },
    });

    expect(metrics.map((metric) => metric.key)).toEqual(['paid_total', 'payment_count']);
    expect(tables).toHaveLength(1);
    // The column set is the union of every row's keys, so a sparse row does
    // not silently drop a column.
    expect(tables[0]?.columns).toEqual(['gateway', 'total', 'count']);
    expect(rest).toEqual({ nested: { a: { b: 1 } } });
  });

  it('reports nothing extra when every value fits a metric', () => {
    expect(splitReportData({ total: 1 }).rest).toBeNull();
    expect(splitReportData(null).metrics).toEqual([]);
  });
});
