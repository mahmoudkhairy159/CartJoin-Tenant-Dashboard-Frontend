import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { apiUrl } from '../../../../testing/api-url';
import { FunnelApiService } from './funnel-api.service';
import { STAGES, defaultDays, dayQuery, parseSnapshot } from './funnel.model';
const id = '11111111-1111-4111-8111-111111111111';
describe('Retained funnel API boundaries', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    return { api: TestBed.inject(FunnelApiService), http: TestBed.inject(HttpTestingController) };
  }
  it('uses calendar-day queries and body-only dates without client scope or period', () => {
    const { api, http } = setup();
    const q = dayQuery('2026-09-01', '2026-11-18')!;
    api.read(q).subscribe();
    const read = http.expectOne((r) => r.url === apiUrl('/reports/shopping-funnel'));
    expect(read.request.params.keys().sort()).toEqual(['from', 'to']);
    read.flush({
      data: {
        report_type: 'shopping-funnel',
        available: false,
        reason: 'not_generated',
        generation: null,
      },
      success: true,
      statusCode: 200,
    });
    api.generate(q).subscribe();
    const gen = http.expectOne(apiUrl('/reports/shopping-funnel/generate'));
    expect(gen.request.body).toEqual(q);
    gen.flush({ data: { generation_id: id, status: 'failed' }, success: true, statusCode: 202 });
    let state = '';
    api.generationStatus(id).subscribe((x) => (state = x));
    http
      .expectOne(apiUrl('/reports/shopping-funnel/generations/' + id))
      .flush({ data: { status: 'failed' }, success: true, statusCode: 200 });
    expect(state).toBe('failed');
    http.verify();
  });
  it('uses only dedicated protected export paths and ignores arbitrary URLs', () => {
    const { api, http } = setup();
    api.export({ from: '2026-10-01', to: '2026-10-31' }).subscribe();
    http
      .expectOne(apiUrl('/reports/shopping-funnel/export'))
      .flush({ data: { job_id: id }, success: true, statusCode: 202 });
    api.exportStatus(id).subscribe();
    http.expectOne(apiUrl('/reports/shopping-funnel/exports/' + id)).flush({
      data: { status: 'ready', download_url: 'https://unsafe.example' },
      success: true,
      statusCode: 200,
    });
    api.download(id).subscribe();
    const req = http.expectOne(apiUrl('/reports/shopping-funnel/exports/' + id + '/download'));
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['{}']));
    expect(() => api.download('https://unsafe.example')).toThrow();
    http.verify();
  });
  it('validates real dates, inclusive93-day bounds and last30 matureUTCdays', () => {
    expect(dayQuery('2026-01-01', '2026-04-03')).not.toBeNull();
    expect(dayQuery('2026-01-01', '2026-04-04')).toBeNull();
    expect(dayQuery('2026-02-29', '2026-03-01')).toBeNull();
    expect(dayQuery('2024-02-29', '2024-03-01')).not.toBeNull();
    expect(dayQuery('2026-03-02', '2026-03-01')).toBeNull();
    expect(defaultDays(new Date('2026-11-19T23:59:00Z'))).toEqual({
      from: '2026-10-19',
      to: '2026-11-17',
    });
  });
  it('does not present malformed or unsupported payloads as a successful empty funnel', () => {
    expect(() => parseSnapshot(undefined)).toThrow();
    expect(() =>
      parseSnapshot({ report_type: 'shopping-funnel', available: true, definition_version: 2 }),
    ).toThrow();
  });
  it('keeps zero denominators unavailable and strips unapproved source fields', () => {
    const result = parseSnapshot({
      report_type: 'shopping-funnel',
      available: true,
      definition_version: 1,
      generation: null,
      period_start: '2026-10-01',
      period_end: '2026-10-31',
      as_of: '2026-11-19T00:00:00Z',
      expected_as_of: '2026-11-19T00:00:00Z',
      generated_at: '2026-11-19T01:00:00Z',
      data: {
        unit: 'recorded_journeys',
        horizon_hours: 24,
        population: { admitted: 2, observed: 0, mature: 2, provisional: 0 },
        customer_ids: ['NEVER DISPLAY'],
        stages: STAGES.map((stage) => ({
          stage,
          journeys: 0,
          raw_journeys: 0,
          missing_prior_journeys: 0,
          rate_from_view: '100.00',
          rate_from_previous: '50.00',
        })),
        coverage: {
          retention_days: 180,
          collection_enabled: false,
          complete: true,
          before_collection_days: 0,
          expired_entry_days: 0,
          collection_ended_early_journeys: 0,
          event_limited_journeys: 0,
          unknown_linkage_journeys: 0,
          test_excluded_journeys: 0,
          provenance_not_established_journeys: 0,
        },
      },
    });
    expect(
      result.data!.stages.every((s) => s.rate_from_view === null && s.rate_from_previous === null),
    ).toBe(true);
    expect(JSON.stringify(result)).not.toContain('NEVER DISPLAY');
  });
});
