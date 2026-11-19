import EMPTY_HTTP from './operations-empty-http.fixture.json';
import EMPTY_EXPORT from './operations-empty-export.fixture.json';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { apiUrl } from '../../../../testing/api-url';
import { OperationsApiService } from './operations-api.service';
import { defaultDays, dayQuery, parseSnapshot, OperationsSnapshot } from './operations.model';
const id = '11111111-1111-4111-8111-111111111111';
function rawSnapshot(complete = true) {
  const actors = { vendor: 0, tenant: 0, platform: 0, customer: 1, system: 0, unknown: 0 };
  const source = {
    complete,
    unknown_population_or_owner: 0,
    unknown_placement_time: 0,
    unknown_lifecycle: 0,
  };
  const section = { available: true, complete };
  return {
    report_type: 'order-operations',
    available: true,
    definition_version: 1,
    generation: null,
    stale: true,
    stale_reason: 'new_observation_day',
    period_start: '2026-09-01',
    period_end: '2026-11-30',
    as_of: '2026-11-19T00:00:00Z',
    expected_as_of: '2026-11-20T00:00:00Z',
    generated_at: '2026-11-19T01:00:00Z',
    data: {
      population: {
        ...section,
        basis: 'placed_child_orders',
        orders: 4,
        first_party_orders: 1,
        vendor_orders: 3,
      },
      cancellation: {
        ...section,
        basis: 'placed_cohort',
        measurement: 'observed_as_of',
        cancelled_orders: 1,
        not_cancelled_as_of: 3,
        pre_confirmation_orders: 0,
        post_confirmation_orders: 1,
        confirmation_order_unknown: 0,
        actor_counts: actors,
        observed_share_pct: complete ? '25.00' : null,
      },
      cancellation_event_counts: {
        ...section,
        basis: 'cancellation_occurred_in_period',
        count: 7,
        actor_counts: actors,
      },
      lifecycle_as_of: {
        ...section,
        basis: 'placed_cohort',
        open: 2,
        terminal: 2,
        unknown: 0,
        by_state: { pending: 2, cancelled: 1, delivered: 1, private_id: 999 },
      },
      dispatch: {
        ...section,
        basis: 'placed_cohort',
        whole_order_dispatched: 2,
        exact_time: 1,
        unknown_time: 1,
        known_not_whole_dispatched: 1,
        unknown_state: 1,
        latency: {
          duration_rounding: 'floor_to_whole_seconds',
          placement_to_dispatch: {
            sample_count: 1,
            percentile_method: 'nearest_rank',
            p50_seconds: 61,
            p90_seconds: 61,
          },
          confirmation_to_dispatch: {
            sample_count: 0,
            percentile_method: 'nearest_rank',
            p50_seconds: null,
            p90_seconds: null,
          },
        },
      },
      sla: {
        ...section,
        basis: 'accepted_vendor_commitments_due_in_period',
        due_commitments: 3,
        cancelled_before_due: 1,
        assessable: 2,
        on_time: 1,
        late_dispatched: 0,
        overdue_without_recorded_dispatch: 1,
        unknown: 0,
        unmonitored_placed_orders: { first_party_no_commitment: 1 },
        reason: null as string | null,
        on_time_share_pct: complete ? '50.00' : null,
      },
      coverage: {
        complete,
        source_rollout_at: null,
        unknown_population_or_owner: 0,
        unknown_placement_time: 0,
        unknown_lifecycle: 0,
        unknown_dispatch_time: 1,
        unknown_cancellation_time: 0,
        unknown_provenance: 0,
        test_excluded: 1,
        commitment_missing_projection: 0,
        legacy_commitment_scope_unresolved: false,
        source_populations: { placed: source, events: source, due: source },
      },
      customer_email: 'NEVER DISPLAY',
      actor_id: 999,
      private_notes: 'NEVER DISPLAY',
    },
  };
}
function snapshot(complete = true): OperationsSnapshot {
  return parseSnapshot(rawSnapshot(complete));
}
const missing = () =>
  parseSnapshot({
    report_type: 'order-operations',
    available: false,
    reason: 'not_generated',
    generation: null,
  });

describe('Recorded operations API boundaries', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    return {
      api: TestBed.inject(OperationsApiService),
      http: TestBed.inject(HttpTestingController),
    };
  }
  it('uses calendar-day queries and body-only dates without client scope or period', () => {
    const { api, http } = setup();
    const q = dayQuery('2026-09-01', '2026-11-18')!;
    api.read(q).subscribe();
    const read = http.expectOne((r) => r.url === apiUrl('/reports/order-operations'));
    expect(read.request.params.keys().sort()).toEqual(['from', 'to']);
    read.flush({
      data: {
        report_type: 'order-operations',
        available: false,
        reason: 'not_generated',
        generation: null,
      },
      success: true,
      statusCode: 200,
    });
    api.generate(q).subscribe();
    const gen = http.expectOne(apiUrl('/reports/order-operations/generate'));
    expect(gen.request.body).toEqual(q);
    gen.flush({ data: { generation_id: id, status: 'failed' }, success: true, statusCode: 202 });
    let state = '';
    api.generationStatus(id).subscribe((x) => (state = x));
    http
      .expectOne(apiUrl('/reports/order-operations/generations/' + id))
      .flush({ data: { status: 'failed' }, success: true, statusCode: 200 });
    expect(state).toBe('failed');
    http.verify();
  });
  it('uses only dedicated protected export paths and ignores arbitrary URLs', () => {
    const { api, http } = setup();
    api.export({ from: '2026-10-01', to: '2026-10-31' }).subscribe();
    http
      .expectOne(apiUrl('/reports/order-operations/export'))
      .flush({ data: { job_id: id }, success: true, statusCode: 202 });
    api.exportStatus(id).subscribe();
    http.expectOne(apiUrl('/reports/order-operations/exports/' + id)).flush({
      data: { status: 'ready', download_url: 'https://unsafe.example' },
      success: true,
      statusCode: 200,
    });
    api.download(id).subscribe();
    const req = http.expectOne(apiUrl('/reports/order-operations/exports/' + id + '/download'));
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['{}']));
    expect(() => api.download('https://unsafe.example')).toThrow();
    http.verify();
  });
  it('validates real dates, inclusive93-day bounds and last30 closedUTCdays', () => {
    expect(dayQuery('2026-01-01', '2026-04-03')).not.toBeNull();
    expect(dayQuery('2026-01-01', '2026-04-04')).toBeNull();
    expect(dayQuery('2026-02-29', '2026-03-01')).toBeNull();
    expect(dayQuery('2024-02-29', '2024-03-01')).not.toBeNull();
    expect(dayQuery('2026-03-02', '2026-03-01')).toBeNull();
    expect(defaultDays(new Date('2026-11-19T23:59:00Z'))).toEqual({
      from: '2026-10-20',
      to: '2026-11-18',
    });
  });
  it('does not present malformed or unsupported payloads as a successful empty operations report', () => {
    expect(() => parseSnapshot(undefined)).toThrow();
    expect(() =>
      parseSnapshot({ report_type: 'order-operations', available: true, definition_version: 2 }),
    ).toThrow();
  });
  it('preserves three distinct populations, null rates, diagnostics and allowlisted sparse maps', () => {
    const parsed = snapshot(false);
    expect(parsed.sections).toHaveLength(7);
    expect(parsed.sections.find((x) => x.key === 'cancellation')?.percentage).toBeNull();
    expect(parsed.sections.find((x) => x.key === 'cancellation_event_counts')?.rows[0]?.value).toBe(
      7,
    );
    expect(JSON.stringify(parsed)).not.toContain('NEVER DISPLAY');
    expect(JSON.stringify(parsed)).not.toContain('private_id');
    expect(parsed.sections.find((x) => x.key === 'dispatch')?.samples[1]?.p50_seconds).toBeNull();
  });
  it('does not accept a changed population, unsupported percentile method or a percentile without samples', () => {
    const raw = rawSnapshot();
    raw.data.cancellation.basis = 'event_counts';
    expect(() => parseSnapshot(raw)).toThrow();
    const timing = rawSnapshot();
    timing.data.dispatch.latency.placement_to_dispatch.percentile_method = 'interpolated';
    expect(() => parseSnapshot(timing)).toThrow();
    const noSample = rawSnapshot();
    noSample.data.dispatch.latency.placement_to_dispatch.sample_count = 0;
    expect(() => parseSnapshot(noSample)).toThrow();
  });
  it('retains unknown commitment diagnostics without adding them to either population', () => {
    const raw = rawSnapshot();
    raw.data.coverage.commitment_missing_projection = 3;
    raw.data.coverage.legacy_commitment_scope_unresolved = true;
    const value = parseSnapshot(raw);
    expect(value.sections.find((x) => x.key === 'coverage')?.legacyScopeUnknown).toBe(true);
    expect(value.sections.find((x) => x.key === 'population')?.rows[0]?.value).toBe(4);
    expect(value.sections.find((x) => x.key === 'sla')?.rows[0]?.value).toBe(3);
  });
  it('retains unavailable section diagnostics and never displays a percentage for a zero assessment', () => {
    const raw = rawSnapshot();
    raw.data.sla.available = false;
    raw.data.sla.reason = 'no_eligible_commitment';
    raw.data.sla.assessable = 0;
    raw.data.sla.on_time_share_pct = '50.00';
    const result = parseSnapshot(raw);
    const sla = result.sections.find((x) => x.key === 'sla')!;
    expect(sla.available).toBe(false);
    expect(sla.reason).toBe('no_eligible_commitment');
    expect(sla.percentage).toBeNull();
    expect(sla.rows.find((x) => x.key === 'overdue_without_recorded_dispatch')?.value).toBe(1);
  });
  it('keeps a known cancellation with unknown initiator without assigning system fault', () => {
    const raw = rawSnapshot();
    raw.data.cancellation.actor_counts.customer = 0;
    raw.data.cancellation.actor_counts.unknown = 1;
    const section = parseSnapshot(raw).sections.find((x) => x.key === 'cancellation')!;
    expect(section.percentage).toBe('25.00');
    expect(section.groups[0]?.rows.find((x) => x.key === 'unknown')?.value).toBe(1);
    expect(section.groups[0]?.rows.find((x) => x.key === 'system')?.value).toBe(0);
  });
  it('parses actual guarded empty-day HTTP and keeps canonical empty export maps without manufacturing a population', () => {
    expect(EMPTY_HTTP.data.data.lifecycle_as_of.by_state).toEqual({});
    expect(EMPTY_EXPORT.data.lifecycle_as_of.by_state).toEqual({});
    expect(EMPTY_EXPORT.data).toEqual(EMPTY_HTTP.data.data);
    const result = parseSnapshot(EMPTY_HTTP.data);
    expect(result.sections).toHaveLength(7);
    expect(
      result.sections
        .find((section) => section.key === 'population')
        ?.rows.find((row) => row.key === 'orders')?.value,
    ).toBe(0);
    expect(
      result.sections.find((section) => section.key === 'lifecycle_as_of')?.groups[0]?.rows,
    ).toEqual([]);
    expect(result.sections.find((section) => section.key === 'sla')?.percentage).toBeNull();
  });
  it('rejects array-shaped sparse maps rather than silently coercing a broken HTTP contract', () => {
    const source = structuredClone(EMPTY_HTTP.data) as unknown as {
      data: { lifecycle_as_of: { by_state: unknown }; sla: { unmonitored_placed_orders: unknown } };
    };
    source.data.lifecycle_as_of.by_state = [];
    expect(() => parseSnapshot(source)).toThrow();
    const unmonitored = structuredClone(EMPTY_HTTP.data) as unknown as {
      data: { sla: { unmonitored_placed_orders: unknown } };
    };
    unmonitored.data.sla.unmonitored_placed_orders = [{ first_party_no_commitment: 1 }];
    expect(() => parseSnapshot(unmonitored)).toThrow();
  });
});
