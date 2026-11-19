import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { apiUrl } from '../../../../testing/api-url';
import HTTP from './lifecycle-http.fixture.json';
import EXPORT from './lifecycle-export.fixture.json';
import { LifecycleApiService } from './lifecycle-api.service';
import { parseSnapshot, defaultMonths, monthQuery, latestMonth } from './lifecycle.model';
const id = '11111111-1111-4111-8111-111111111111';
const audience = 'tenant' as const;
// Deliberate invalid wire mutations exercise the boundary without changing the captured serialization fixture.
function object(value: unknown): Record<string, unknown> {
  return value as Record<string, unknown>;
}
function at(value: unknown, ...path: string[]): Record<string, unknown> {
  let current = value;
  for (const key of path) current = object(current)[key];
  return object(current);
}
function retentionFixture() {
  const raw = structuredClone(HTTP.data);
  at(raw, 'data', 'commercial_retention', 'workspaces')['cohorts'] = [
    {
      month: '2026-01',
      merchants: 4,
      month_zero_active: 2,
      complete: true,
      cells: Array.from({ length: 12 }, (_, offset) => ({
        offset,
        month: '2026-' + String(offset + 1).padStart(2, '0'),
        observation: offset === 11 ? 'future' : offset === 10 ? 'partial' : 'complete',
        active: offset === 11 ? null : offset === 3 ? 3 : 1,
        repeat_active: offset === 11 ? null : 1,
        complete: true,
        activity_share_pct: offset === 11 ? null : offset === 3 ? '75.00' : '25.00',
        repeat_retention_pct: offset === 11 ? null : '50.00',
      })),
    },
  ];
  return raw;
}
describe('Merchant lifecycle monthly API and privacy boundaries', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    return {
      api: TestBed.inject(LifecycleApiService),
      http: TestBed.inject(HttpTestingController),
    };
  }
  it('sends only monthly selection fields and restores durable generation status', () => {
    const { api, http } = setup();
    const query = monthQuery('2026-01', '2026-11')!;
    api.read(query).subscribe();
    const read = http.expectOne((r) => r.url === apiUrl('/reports/merchant-lifecycle'));
    expect(read.request.params.keys().sort()).toEqual(['from_month', 'to_month']);
    read.flush({
      data: { report_type: 'merchant-lifecycle', available: false, generation: null },
      success: true,
      statusCode: 200,
    });
    api.generate(query).subscribe();
    const generate = http.expectOne(apiUrl('/reports/merchant-lifecycle/generate'));
    expect(generate.request.body).toEqual(query);
    generate.flush({
      data: { generation_id: id, status: 'failed' },
      success: true,
      statusCode: 202,
    });
    let state = '';
    api.generationStatus(id).subscribe((value) => (state = value));
    http
      .expectOne(apiUrl('/reports/merchant-lifecycle/generations/' + id))
      .flush({ data: { status: 'failed' }, success: true, statusCode: 200 });
    expect(state).toBe('failed');
    http.verify();
  });
  it('uses dedicated actor-private export paths and never follows arbitrary download URLs', () => {
    const { api, http } = setup();
    api.export({ from_month: '2026-01', to_month: '2026-11' }).subscribe();
    http
      .expectOne(apiUrl('/reports/merchant-lifecycle/export'))
      .flush({ data: { job_id: id }, success: true, statusCode: 202 });
    api.exportStatus(id).subscribe();
    http
      .expectOne(apiUrl('/reports/merchant-lifecycle/exports/' + id))
      .flush({
        data: { status: 'ready', download_url: 'https://unsafe.example' },
        success: true,
        statusCode: 200,
      });
    api.download(id).subscribe();
    const request = http.expectOne(
      apiUrl('/reports/merchant-lifecycle/exports/' + id + '/download'),
    );
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob([JSON.stringify(EXPORT)]));
    expect(() => api.download('https://unsafe.example')).toThrow();
    http.verify();
  });
  it('validates twelve inclusive calendar months and uses UTC current-month defaults', () => {
    expect(monthQuery('2026-01', '2026-12')).not.toBeNull();
    expect(monthQuery('2025-12', '2026-12')).toBeNull();
    expect(monthQuery('2026-13', '2026-14')).toBeNull();
    expect(monthQuery('2026-02', '2026-01')).toBeNull();
    expect(defaultMonths(new Date('2026-11-19T12:00:00Z'))).toEqual({
      from_month: '2025-12',
      to_month: '2026-11',
    });
    expect(latestMonth(new Date('2026-03-01T00:30:00+02:00'))).toBe('2026-02');
  });
  it('parses actual guarded queued-worker DB-cast HTTP/export serialization without raw source fields', () => {
    const value = parseSnapshot(HTTP.data, audience);
    expect(value.available).toBe(true);
    expect(value.data).not.toBeNull();
    expect(EXPORT.data).toEqual(HTTP.data.data);
    expect(value.data?.activation.workspaces.milestones).toHaveLength(6);
    expect(JSON.stringify(value)).not.toContain('review_notes');
    expect(JSON.stringify(value)).not.toContain('provider_reference');
  });
  it('keeps activity and repeat retention baselines distinct, and suppresses partial/future rates without replacing counts', () => {
    const result = parseSnapshot(retentionFixture(), audience);
    const cohort = result.data!.commercial_retention.workspaces.cohorts[0]!;
    expect(cohort.merchants).toBe(4);
    expect(cohort.month_zero_active).toBe(2);
    expect(cohort.cells[3]?.active).toBe(3);
    expect(cohort.cells[3]?.repeat_active).toBe(1);
    expect(cohort.cells[3]?.activity_share_pct).toBe('75.00');
    expect(cohort.cells[3]?.repeat_retention_pct).toBe('50.00');
    expect(cohort.cells[10]?.active).toBe(1);
    expect(cohort.cells[10]?.activity_share_pct).toBeNull();
    expect(cohort.cells[11]?.active).toBeNull();
    expect(cohort.cells[11]?.repeat_retention_pct).toBeNull();
  });
  it('does not turn incomplete or zero month-zero baselines into final percentages', () => {
    const raw = retentionFixture(),
      cohort = at(raw, 'data', 'commercial_retention', 'workspaces')['cohorts'] as Record<
        string,
        unknown
      >[];
    cohort[0]!['month_zero_active'] = 0;
    let result = parseSnapshot(raw, audience).data!.commercial_retention.workspaces.cohorts[0]!;
    expect(result.cells[3]?.activity_share_pct).toBe('75.00');
    expect(result.cells[3]?.repeat_retention_pct).toBeNull();
    cohort[0]!['complete'] = false;
    result = parseSnapshot(raw, audience).data!.commercial_retention.workspaces.cohorts[0]!;
    expect(result.cells[3]?.active).toBe(3);
    expect(result.cells[3]?.activity_share_pct).toBeNull();
  });
  it('keeps independently observed delivery and incomplete first-offer history without fabricating a funding stage or exact time', () => {
    const raw = structuredClone(HTTP.data);
    const milestones = at(raw, 'data', 'activation', 'workspaces', 'milestones');
    object(milestones['funded_purchase'])['observed'] = 0;
    object(milestones['complete_delivery'])['observed'] = 1;
    const offer = object(milestones['eligible_offer']);
    offer['observed'] = 1;
    offer['proven_first'] = 0;
    offer['complete'] = false;
    offer['latency'] = {
      sample_count: 0,
      percentile_method: 'nearest_rank',
      duration_rounding: 'floor_to_whole_seconds',
      p50_seconds: null,
      p90_seconds: null,
    };
    const result = parseSnapshot(raw, audience).data!.activation.workspaces.milestones;
    expect(result.find((row) => row.key === 'complete_delivery')?.observed).toBe(1);
    expect(result.find((row) => row.key === 'funded_purchase')?.observed).toBe(0);
    expect(result.find((row) => row.key === 'eligible_offer')?.proven_first).toBe(0);
    expect(result.find((row) => row.key === 'eligible_offer')?.latency.p50_seconds).toBeNull();
  });
  it('rejects array-shaped finite dictionaries, unsupported timing methods and invalid monthly cells', () => {
    const map = structuredClone(HTTP.data);
    at(map, 'data', 'activation', 'workspaces')['milestones'] = [];
    expect(() => parseSnapshot(map, audience)).toThrow();
    const method = structuredClone(HTTP.data);
    at(method, 'data', 'activation', 'workspaces', 'milestones', 'eligible_offer', 'latency')[
      'percentile_method'
    ] = 'interpolated';
    expect(() => parseSnapshot(method, audience)).toThrow();
    const future = retentionFixture();
    const cohorts = at(future, 'data', 'commercial_retention', 'workspaces')['cohorts'] as {
      cells: Record<string, unknown>[];
    }[];
    cohorts[0]!.cells[11]!['active'] = 0;
    expect(() => parseSnapshot(future, audience)).toThrow();
  });
  it('maps unknown source reasons to safe generic labels and strips unrelated private payloads', () => {
    const raw = structuredClone(HTTP.data);
    at(raw, 'data', 'coverage', 'sources')['offers'] = {
      complete: false,
      source_rollout_at: null,
      legacy_scope_unresolved: false,
      unknown_baseline: 1,
      unknown_time: 1,
      unknown_provenance: 1,
      reason: 'private email/person or internal details',
    };
    at(raw, 'data')['review_notes'] = 'NEVER DISPLAY';
    const result = parseSnapshot(raw, audience);
    expect(result.data?.coverage.sources.find((row) => row.key === 'offers')?.reason).toBe(
      'unknown',
    );
    expect(JSON.stringify(result)).not.toContain('private email');
    expect(JSON.stringify(result)).not.toContain('NEVER DISPLAY');
  });
});
