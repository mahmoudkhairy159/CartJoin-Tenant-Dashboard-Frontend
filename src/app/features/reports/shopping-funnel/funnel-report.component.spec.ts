import { formatDate } from '@angular/common';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { EMPTY, Subject, of, throwError } from 'rxjs';
import { I18nService } from '@core/i18n/i18n.service';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import '@core/i18n/app-locale';

import { FunnelApiService } from './funnel-api.service';
import { FunnelReportComponent } from './funnel-report.component';
import { STAGES, FunnelSnapshot, parseSnapshot } from './funnel.model';
const id = '11111111-1111-4111-8111-111111111111';
function snapshot(provisional = 0, complete = true): FunnelSnapshot {
  return parseSnapshot({
    report_type: 'shopping-funnel',
    available: true,
    definition_version: 1,
    generation: null,
    stale: true,
    stale_reason: 'new_observation_day',
    as_of: '2026-11-19T00:00:00Z',
    expected_as_of: '2026-11-20T00:00:00Z',
    generated_at: '2026-11-19T01:00:00Z',
    period_start: '2026-09-01',
    period_end: '2026-11-30',
    data: {
      unit: 'recorded_journeys',
      horizon_hours: 24,
      population: { admitted: 8, observed: 7, mature: 8 - provisional, provisional },
      customer_ids: ['NEVER DISPLAY'],
      stages: STAGES.map((stage, i) => ({
        stage,
        journeys: 5 - i,
        raw_journeys: 7 - i,
        missing_prior_journeys: 2,
        rate_from_view: '20.00',
        rate_from_previous: '50.00',
      })),
      coverage: {
        collection_started_at: '2026-09-01T00:00:00Z',
        retained_from: '2026-09-01T00:00:00Z',
        retention_days: 180,
        collection_enabled: false,
        before_collection_days: 0,
        expired_entry_days: 0,
        collection_ended_early_journeys: 0,
        event_limited_journeys: 0,
        unknown_linkage_journeys: 0,
        test_excluded_journeys: 1,
        provenance_not_established_journeys: 1,
        complete,
        reason: complete ? null : 'before_rollout',
      },
    },
  });
}
const missing = () =>
  parseSnapshot({
    report_type: 'shopping-funnel',
    available: false,
    reason: 'not_generated',
    generation: null,
  });
describe('Retained shopping funnel workflows', () => {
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
        { provide: FunnelApiService, useValue: api },
        { provide: I18nService, useValue: { language: language.asReadonly() } },
        { provide: SessionStore, useValue: { tenantAdmin: signal(null) } },
        { provide: PermissionService, useValue: { hasAny: () => allowed() } },
      ],
    });
    const fixture = TestBed.createComponent(FunnelReportComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, api, language, allowed };
  }
  afterEach(() => vi.useRealTimers());
  it('separates ordered stages from admitted raw volumes and never exposes unknown fields', () => {
    const { fixture } = setup();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('shoppingFunnel.rawTitle');
    expect(text).toContain('shoppingFunnel.missingPrior');
    expect(text).toContain('20.00%');
    expect(text).not.toContain('NEVER DISPLAY');
    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(10);
  });
  it('suppresses all final rates for provisional or incomplete coverage without inventing zero percent', () => {
    for (const result of [snapshot(1, true), snapshot(0, false)]) {
      TestBed.resetTestingModule();
      const { fixture } = setup({ read: vi.fn().mockReturnValue(of(result)) });
      expect(fixture.nativeElement.textContent).not.toContain('20.00%');
      expect(fixture.nativeElement.textContent).not.toContain('0%');
      expect(fixture.nativeElement.textContent).toContain('shoppingFunnel.provisionalHint');
    }
  });
  it('distinguishes missing snapshots from failed reads and never auto-generates', () => {
    const { fixture, component, api } = setup({ read: vi.fn().mockReturnValue(of(missing())) });
    expect(fixture.nativeElement.textContent).toContain('shoppingFunnel.missing');
    expect(api.generate).not.toHaveBeenCalled();
    api.read.mockReturnValue(throwError(() => Error('offline')));
    component.load();
    fixture.detectChanges();
    expect(component.error()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('shoppingFunnel.error');
  });
  it('cancels former date-window reads and rejects their late result', () => {
    const former = new Subject<FunnelSnapshot>();
    const { component, api } = setup({ read: vi.fn().mockReturnValue(former) });
    api.read.mockReturnValue(of(missing()));
    component.fromDay.set('2026-10-01');
    component.toDay.set('2026-10-31');
    component.apply();
    former.next(snapshot());
    expect(component.snapshot()?.available).toBe(false);
  });
  it('keeps yesterday selectable while defaults use fully mature entry days', () => {
    const { component, api } = setup();
    expect(component.toDay() < component.maxDay).toBe(true);
    component.fromDay.set(component.maxDay);
    component.toDay.set(component.maxDay);
    component.apply();
    expect(component.rangeError()).toBe(false);
    expect(api.read).toHaveBeenLastCalledWith({ from: component.maxDay, to: component.maxDay });
  });
  it('keeps the loaded report visible while refreshing the same date range', () => {
    const { fixture, component, api } = setup();
    const pending = new Subject<FunnelSnapshot>();
    api.read.mockReturnValueOnce(pending);
    component.load();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-entity-card').getAttribute('aria-busy')).toBe('true');
    expect(fixture.nativeElement.textContent).toContain('shoppingFunnel.rawTitle');
    expect(fixture.nativeElement.querySelector('app-loading-block')).toBeNull();
    component.requestExport();
    expect(api.export).not.toHaveBeenCalled();

    pending.next(snapshot());
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-entity-card').getAttribute('aria-busy')).toBe('false');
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
