import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { apiUrl } from '../../../testing/api-url';
import { FinanceStatementApi } from './finance-statement-api.service';

describe('FinanceStatementApi', () => {
  const id = 'bf49b7df-d230-49c8-a243-1c0b96e50adc';
  const filtersForSettlement = {
    vendor_id: 4,
    currency_id: 2,
    from: '2026-11-01',
    to: '2026-12-01',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    TestBed.inject(HttpTestingController).verify();
  });

  it('normalizes queued and ready statuses and downloads only from its authenticated route', () => {
    const http = TestBed.inject(HttpTestingController);
    let filters = filtersForSettlement;
    const source = TestBed.inject(FinanceStatementApi).source('settlements', () => filters);

    const queued = vi.fn();
    source.start().subscribe(queued);
    const start = http.expectOne(apiUrl('/settlements/export'));
    expect(start.request.body).toEqual(filters);
    const requested = filters;
    filters = { ...filters, currency_id: 7 };
    expect(source.lastRequested()).toEqual(requested);
    start.flush({ success: true, statusCode: 202, data: { job_id: id, status: 'queued' } });
    expect(queued).toHaveBeenCalledWith(expect.objectContaining({ job_id: id, status: 'QUEUED' }));

    const ready = vi.fn();
    source.status(id).subscribe(ready);
    http.expectOne(apiUrl('/settlements/exports/' + id)).flush({
      success: true,
      statusCode: 200,
      data: { job_id: id, status: 'ready', download_url: 'https://example.com/untrusted' },
    });
    expect(ready).toHaveBeenCalledWith(
      expect.objectContaining({ job_id: id, status: 'COMPLETED' }),
    );

    const download = vi.fn();
    source.download(id).subscribe(download);
    const request = http.expectOne(apiUrl('/settlements/exports/' + id + '/download'));
    expect(request.request.responseType).toBe('blob');
    const csv = new Blob(['credit,debit'], { type: 'text/csv' });
    request.flush(csv);
    expect(download).toHaveBeenCalledWith(csv);
    expect(() => source.download('../download')).toThrow('Invalid statement job ID');
  });

  it('allows a slow status request and retries one timeout using the same job', () => {
    vi.useFakeTimers();
    const http = TestBed.inject(HttpTestingController);
    const source = TestBed.inject(FinanceStatementApi).source(
      'settlements',
      () => filtersForSettlement,
    );
    const url = apiUrl('/settlements/exports/' + id);
    const ready = vi.fn();
    source.status(id).subscribe(ready);
    const first = http.expectOne(url);

    vi.advanceTimersByTime(3_500);
    expect(first.cancelled).toBe(false);
    vi.advanceTimersByTime(6_500);
    expect(first.cancelled).toBe(true);
    http.expectNone(url);

    vi.advanceTimersByTime(250);
    http.expectOne(url).flush({ data: { job_id: id, status: 'ready' } });
    expect(ready).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ job_id: id, status: 'COMPLETED' }),
    );
  });

  it.each([403, 404])(
    'does not retry a terminal HTTP %s from the job status endpoint',
    (status) => {
      vi.useFakeTimers();
      const http = TestBed.inject(HttpTestingController);
      const source = TestBed.inject(FinanceStatementApi).source(
        'settlements',
        () => filtersForSettlement,
      );
      const url = apiUrl('/settlements/exports/' + id);
      const failed = vi.fn();
      source.status(id).subscribe({ error: failed });
      http.expectOne(url).flush(null, { status, statusText: 'Status unavailable' });

      vi.advanceTimersByTime(30_000);
      expect(failed).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ status }));
      http.expectNone(url);
    },
  );
});
