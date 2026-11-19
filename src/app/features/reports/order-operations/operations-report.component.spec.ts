import EMPTY_HTTP from './operations-empty-http.fixture.json';
import { formatDate } from '@angular/common';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import EN from '../../../../../public/i18n/en.json';
import AR from '../../../../../public/i18n/ar.json';
import { EMPTY, Subject, of, throwError } from 'rxjs';
import { I18nService } from '@core/i18n/i18n.service';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import '@core/i18n/app-locale';

import { OperationsApiService } from './operations-api.service';
import { OperationsReportComponent } from './operations-report.component';
import { OperationsSnapshot, parseSnapshot } from './operations.model';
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
describe('Recorded order operations workflows', () => {
  function setup(overrides = {}) {
    const api = {
      audience: 'tenant',
      read: vi.fn().mockReturnValue(of(snapshot())),
      generate: vi.fn().mockReturnValue(of({ id, status: 'queued' })),
      generationStatus: vi.fn().mockReturnValue(of('processing')),
      export: vi.fn().mockReturnValue(of({ id, status: 'queued' })),
      exportStatus: vi.fn().mockReturnValue(of('processing')),
      download: vi.fn().mockReturnValue(EMPTY),
      ...overrides,
    };
    const language = signal<'en' | 'ar'>('en'),
      allowed = signal(true);
    TestBed.configureTestingModule({
      providers: [
        provideTranslateService({ lang: 'en' }),
        { provide: OperationsApiService, useValue: api },
        { provide: I18nService, useValue: { language: language.asReadonly() } },
        { provide: SessionStore, useValue: { tenantAdmin: signal(null) } },
        { provide: PermissionService, useValue: { hasAny: () => allowed() } },
      ],
    });
    const fixture = TestBed.createComponent(OperationsReportComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, api, language, allowed };
  }
  afterEach(() => vi.useRealTimers());
  it.each(['en', 'ar'] as const)(
    'renders actual %s catalog loading/error copy for order operations, without another report subject',
    (locale) => {
      const pending = new Subject<OperationsSnapshot>();
      const { fixture, language } = setup({ read: vi.fn().mockReturnValue(pending) });
      const translations = TestBed.inject(TranslateService);
      const catalog = locale === 'en' ? EN : AR;
      translations.setTranslation(locale, catalog);
      translations.use(locale);
      language.set(locale);
      fixture.detectChanges();
      const otherSubject =
        /shopping[- ]funnel|\bjourneys?\b|\badmissions?\b|\bentry[ -]days?\b|\bfunded\b|مراحل التسوق|أيام الدخول|قبول الرحلات|رحلات/i;
      expect(JSON.stringify(catalog.orderOperations)).not.toMatch(otherSubject);
      expect(fixture.nativeElement.textContent).toContain(
        locale === 'en'
          ? 'Loading the saved order-operations snapshot…'
          : 'جارٍ تحميل لقطة عمليات الطلبات المحفوظة…',
      );
      expect(fixture.nativeElement.textContent).not.toMatch(otherSubject);
      pending.error(Error('offline'));
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain(
        locale === 'en'
          ? 'Unable to read a supported order-operations snapshot. Check the selected reporting days and your access.'
          : 'تعذرت قراءة لقطة مدعومة لعمليات الطلبات. راجع أيام التقرير المختارة وصلاحيات الوصول.',
      );
      expect(fixture.nativeElement.textContent).not.toMatch(otherSubject);
      expect(fixture.nativeElement.textContent).not.toContain('orderOperations.error');
    },
  );
  it('renders an actual saved empty-day HTTP snapshot as seven evidence sections without a parse failure or final rate', () => {
    const { fixture, component } = setup({
      read: vi.fn().mockReturnValue(of(parseSnapshot(EMPTY_HTTP.data))),
    });
    expect(component.error()).toBe(false);
    expect(component.snapshot()?.available).toBe(true);
    expect(fixture.nativeElement.querySelectorAll('section').length).toBe(7);
    expect(fixture.nativeElement.textContent).toContain('orderOperations.sections.lifecycle_as_of');
    expect(fixture.nativeElement.textContent).toContain('orderOperations.noEligibleCommitment');
    expect(fixture.nativeElement.textContent).not.toMatch(/\d+\.\d{2}%/);
  });
  it('shows seven independent populations, actor categories and supported whole-second samples without private fields', () => {
    const { fixture } = setup();
    const text = fixture.nativeElement.textContent;
    expect(fixture.nativeElement.querySelectorAll('section').length).toBe(7);
    expect(text).toContain('orderOperations.bases.cancellation_occurred_in_period');
    expect(text).toContain('orderOperations.bases.accepted_vendor_commitments_due_in_period');
    expect(text).toContain('25.00%');
    expect(text).toContain('50.00%');
    expect(text).toContain('orderOperations.latencyMethod');
    expect(text).not.toContain('NEVER DISPLAY');
    expect(text).not.toContain('private_id');
  });
  it('keeps incomplete counts but never invents final cancellation or timeliness percentages', () => {
    const { fixture } = setup({ read: vi.fn().mockReturnValue(of(snapshot(false))) });
    expect(fixture.nativeElement.textContent).not.toContain('25.00%');
    expect(fixture.nativeElement.textContent).not.toContain('50.00%');
    expect(fixture.nativeElement.textContent).toContain('orderOperations.incomplete');
  });
  it('distinguishes missing snapshots from failed reads and never auto-generates', () => {
    const { fixture, component, api } = setup({ read: vi.fn().mockReturnValue(of(missing())) });
    expect(fixture.nativeElement.textContent).toContain('orderOperations.missing');
    expect(api.generate).not.toHaveBeenCalled();
    api.read.mockReturnValue(throwError(() => Error('offline')));
    component.load();
    fixture.detectChanges();
    expect(component.error()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('orderOperations.error');
  });
  it('cancels former date-window reads and rejects their late result', () => {
    const former = new Subject<OperationsSnapshot>();
    const { component, api } = setup({ read: vi.fn().mockReturnValue(former) });
    api.read.mockReturnValue(of(missing()));
    component.fromDay.set('2026-10-01');
    component.toDay.set('2026-10-31');
    component.apply();
    former.next(snapshot());
    expect(component.snapshot()?.available).toBe(false);
  });
  it('defaults to the last thirty closed UTC days with yesterday included', () => {
    const { component, api } = setup();
    expect(component.toDay()).toBe(component.maxDay);
    component.fromDay.set(component.maxDay);
    component.toDay.set(component.maxDay);
    component.apply();
    expect(component.rangeError()).toBe(false);
    expect(api.read).toHaveBeenLastCalledWith({ from: component.maxDay, to: component.maxDay });
  });
  it('blocks dirty or invalid/future date commands', () => {
    const { component, api } = setup();
    component.fromDay.set('2026-02-30');
    component.requestGeneration();
    component.requestExport();
    expect(api.generate).not.toHaveBeenCalled();
    expect(api.export).not.toHaveBeenCalled();
    component.apply();
    expect(component.rangeError()).toBe(true);
    expect(component.snapshot()).toBeNull();
    component.fromDay.set('2099-01-01');
    component.toDay.set('2099-01-02');
    component.apply();
    expect(component.applied()).toBeNull();
  });
  it('restores durable queued state and cancels polling when the entry window changes', () => {
    vi.useFakeTimers();
    const absent = missing();
    absent.generation = { id, status: 'queued' };
    const { component, api } = setup({ read: vi.fn().mockReturnValue(of(absent)) });
    vi.advanceTimersByTime(0);
    expect(api.generationStatus).toHaveBeenCalledTimes(1);
    api.read.mockReturnValue(of(missing()));
    component.fromDay.set('2026-10-01');
    component.toDay.set('2026-10-31');
    component.apply();
    vi.advanceTimersByTime(9000);
    expect(api.generationStatus).toHaveBeenCalledTimes(1);
  });
  it('does not reset exhausted work or poll a terminal failed generation', () => {
    const { component, api } = setup({
      generate: vi.fn().mockReturnValue(of({ id, status: 'failed' })),
    });
    component.requestGeneration();
    expect(component.generation()?.status).toBe('failed');
    expect(api.generationStatus).not.toHaveBeenCalled();
  });
  it('does not cancel a slow in-flight status read on each polling tick', () => {
    vi.useFakeTimers();
    const slow = new Subject<'ready'>();
    const { component, api } = setup({ generationStatus: vi.fn().mockReturnValue(slow) });
    component.requestGeneration();
    vi.advanceTimersByTime(9000);
    expect(api.generationStatus).toHaveBeenCalledTimes(1);
    slow.next('ready');
    slow.complete();
    expect(api.read).toHaveBeenCalledTimes(2);
  });
  it('shows timeout as a read error rather than a failed work item', () => {
    vi.useFakeTimers();
    const { component } = setup({ generationStatus: vi.fn().mockReturnValue(new Subject()) });
    component.requestGeneration();
    vi.advanceTimersByTime(15001);
    expect(component.generationError()).toBe(true);
    expect(component.generation()?.status).toBe('queued');
  });
  it('bounds pending polling and allows only a ready private export to download', () => {
    vi.useFakeTimers();
    const { component, api } = setup();
    component.requestGeneration();
    vi.advanceTimersByTime(120000);
    expect(component.generationWaiting()).toBe(true);
    expect(component.generation()?.status).toBe('processing');
    component.download();
    expect(api.download).not.toHaveBeenCalled();
    api.exportStatus.mockReturnValue(of('ready'));
    component.requestExport();
    vi.advanceTimersByTime(0);
    component.download();
    expect(api.download).toHaveBeenCalledWith(id);
  });
  it('preserves calendar boundaries and changes Arabic dates reactively without granting actions', () => {
    const { fixture, language, allowed } = setup();
    for (const locale of ['en', 'ar'] as const) {
      language.set(locale);
      fixture.detectChanges();
      const text = fixture.nativeElement.querySelector('.metadata').textContent;
      expect(text).toContain(formatDate('2026-09-01T00:00:00Z', 'mediumDate', locale, 'UTC'));
      expect(text).toContain(formatDate('2026-11-30T00:00:00Z', 'mediumDate', locale, 'UTC'));
      expect(text).not.toContain(formatDate('2026-08-31T00:00:00Z', 'mediumDate', locale, 'UTC'));
    }
    allowed.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.actions button')).toBeNull();
  });
});
