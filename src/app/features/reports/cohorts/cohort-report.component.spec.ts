import { formatDate } from '@angular/common';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { EMPTY, Subject, of, throwError } from 'rxjs';
import { I18nService } from '@core/i18n/i18n.service';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import '@core/i18n/app-locale';
import { CohortApiService } from './cohort-api.service';
import { CohortReportComponent } from './cohort-report.component';
import { CohortSnapshot, parseSnapshot } from './cohort.model';

const id = '11111111-1111-4111-8111-111111111111';
function snapshot(audience: 'tenant' | 'vendor' = 'tenant'): CohortSnapshot {
  return parseSnapshot(
    {
      report_type: 'customer-cohorts',
      available: true,
      definition_version: 1,
      generation: null,
      stale: true,
      stale_reason: 'new_observation_day',
      as_of: '2026-03-15T00:00:00Z',
      expected_as_of: '2026-11-19T00:00:00Z',
      generated_at: '2026-03-15T01:00:00Z',
      period_start: '2025-12-01',
      period_end: '2026-11-30',
      data: {
        acquisition: {
          registrations: { available: true, count: 99, origin: 'this_store' },
          relationships: { available: true, count: 101 },
        },
        coverage: {
          unknown_registration: 1,
          unknown_relationships: 2,
          unknown_purchase_identity: 3,
          unknown_purchase_time: 4,
          unknown_purchase_provenance: 5,
          test_excluded: 6,
          guest_purchase_groups: 7,
        },
        customer_ids: ['NEVER DISPLAY'],
        cohorts: [
          {
            month: '2026-01',
            buyers: 4,
            cohort_complete: true,
            cells: Array.from({ length: 12 }, (_, i) => ({
              offset: i + 1,
              month: new Date(Date.UTC(2026, i + 1, 1)).toISOString().slice(0, 7),
              observation: i === 0 ? 'complete' : i === 1 ? 'partial' : 'future',
              buyers: i === 0 ? 1 : i === 1 ? 2 : null,
              rate: i === 0 ? '25.00' : null,
            })),
          },
        ],
      },
    },
    audience,
  );
}
const missing = () =>
  ({
    available: false,
    generation: null,
    stale: false,
    stale_reason: null,
    as_of: null,
    expected_as_of: null,
    generated_at: null,
    period_start: null,
    period_end: null,
    data: null,
  }) as CohortSnapshot;
describe('Customer cohort snapshot workflows', () => {
  function setup(overrides = {}, audience: 'tenant' | 'vendor' = 'tenant') {
    const api = {
      audience,
      read: vi.fn().mockReturnValue(of(snapshot(audience))),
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
        { provide: CohortApiService, useValue: api },
        { provide: I18nService, useValue: { language: language.asReadonly() } },
        { provide: SessionStore, useValue: { tenantAdmin: signal(null) } },
        { provide: PermissionService, useValue: { hasAny: () => allowed() } },
      ],
    });
    const fixture = TestBed.createComponent(CohortReportComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, api, language, allowed };
  }
  afterEach(() => {
    vi.useRealTimers();
  });
  it('renders explicit server staleness, partial counts without a rate and future cells without invented zeros', () => {
    const { fixture } = setup();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('cohortReports.stale');
    expect(text).toContain('25.00%');
    expect(text).toContain('cohortReports.ratePending');
    expect(text).toContain('cohortReports.future');
    expect(text).not.toContain('NEVER DISPLAY');
    expect(fixture.nativeElement.querySelector('.partial').textContent).not.toContain('%');
    expect(fixture.nativeElement.querySelector('.future').textContent).not.toContain('0%');
  });
  it('distinguishes missing snapshots from failed reads and does not generate automatically', () => {
    const { fixture, component, api } = setup({ read: vi.fn().mockReturnValue(of(missing())) });
    expect(fixture.nativeElement.textContent).toContain('cohortReports.missing');
    expect(api.generate).not.toHaveBeenCalled();
    api.read.mockReturnValue(throwError(() => new Error('offline')));
    component.load();
    fixture.detectChanges();
    expect(component.error()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('cohortReports.error');
  });
  it('cancels an old date-window read and ignores its late payload', () => {
    const first = new Subject<CohortSnapshot>(),
      second = new Subject<CohortSnapshot>();
    const { component } = setup({
      read: vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second),
    });
    component.fromMonth.set('2026-01');
    component.toMonth.set('2026-02');
    component.apply();
    const current = snapshot();
    current.stale = false;
    second.next(current);
    first.next(snapshot());
    expect(component.snapshot()?.stale).toBe(false);
  });
  it('blocks commands for unapplied or invalid ranges instead of exporting another visible window', () => {
    const { component, api } = setup();
    component.fromMonth.set('2020-01');
    component.toMonth.set('2026-11');
    component.requestGeneration();
    component.requestExport();
    expect(api.generate).not.toHaveBeenCalled();
    expect(api.export).not.toHaveBeenCalled();
    component.apply();
    expect(component.rangeError()).toBe(true);
    expect(component.snapshot()).toBeNull();
  });
  it('restores queued work from GET and stops polling after changing filters', () => {
    vi.useFakeTimers();
    const queued = { ...missing(), generation: { id, status: 'queued' as const } };
    const { component, api } = setup({
      read: vi.fn().mockReturnValueOnce(of(queued)).mockReturnValue(of(missing())),
    });
    vi.advanceTimersByTime(0);
    expect(api.generationStatus).toHaveBeenCalledTimes(1);
    component.fromMonth.set('2026-01');
    component.toMonth.set('2026-02');
    component.apply();
    vi.advanceTimersByTime(9000);
    expect(api.generationStatus).toHaveBeenCalledTimes(1);
  });
  it('does not promise a new retry when generation returns existing exhausted work', () => {
    const { component, fixture, api } = setup({
      generate: vi.fn().mockReturnValue(of({ id, status: 'failed' })),
    });
    component.requestGeneration();
    fixture.detectChanges();
    expect(component.generation()?.status).toBe('failed');
    expect(api.generationStatus).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('cohortReports.generation.failed');
  });
  it('re-reads the snapshot only after generation is ready', () => {
    vi.useFakeTimers();
    const { component, api } = setup({ generationStatus: vi.fn().mockReturnValue(of('ready')) });
    component.requestGeneration();
    vi.advanceTimersByTime(0);
    expect(api.read).toHaveBeenCalledTimes(2);
    expect(component.generating()).toBe(false);
  });
  it('lets a slow status read finish without overlapping or repeatedly cancelling it', () => {
    vi.useFakeTimers();
    const slow = new Subject<'ready'>();
    const { component, api } = setup({ generationStatus: vi.fn().mockReturnValue(slow) });
    component.requestGeneration();
    vi.advanceTimersByTime(9000);
    expect(api.generationStatus).toHaveBeenCalledTimes(1);
    slow.next('ready');
    slow.complete();
    expect(api.read).toHaveBeenCalledTimes(2);
    expect(component.generationError()).toBe(false);
  });
  it('ends an unresponsive status read without inventing a failed job', () => {
    vi.useFakeTimers();
    const { component } = setup({ generationStatus: vi.fn().mockReturnValue(new Subject()) });
    component.requestGeneration();
    vi.advanceTimersByTime(15001);
    expect(component.generationError()).toBe(true);
    expect(component.generation()?.status).toBe('queued');
    expect(component.generationWaiting()).toBe(false);
  });
  it('cancels both active status requests on destroy without publishing a timeout', () => {
    vi.useFakeTimers();
    const generation = new Subject<'ready'>();
    const exported = new Subject<'ready'>();
    const { component, api, fixture } = setup({
      generationStatus: vi.fn().mockReturnValue(generation),
      exportStatus: vi.fn().mockReturnValue(exported),
    });
    component.requestGeneration();
    component.requestExport();
    vi.advanceTimersByTime(0);
    expect(generation.observed).toBe(true);
    expect(exported.observed).toBe(true);
    fixture.destroy();
    expect(generation.observed).toBe(false);
    expect(exported.observed).toBe(false);
    generation.next('ready');
    exported.next('ready');
    vi.advanceTimersByTime(120000);
    expect(component.generationWaiting()).toBe(false);
    expect(component.exportWaiting()).toBe(false);
    expect(api.read).toHaveBeenCalledTimes(1);
  });
  it('waits for the current snapshot before allowing generation', () => {
    const read = new Subject<CohortSnapshot>();
    const { component, fixture, api } = setup({ read: vi.fn().mockReturnValue(read) });
    const generate: HTMLButtonElement = fixture.nativeElement.querySelector('.actions button');
    expect(generate.disabled).toBe(true);
    component.requestGeneration();
    expect(api.generate).not.toHaveBeenCalled();
    read.next(missing());
    fixture.detectChanges();
    expect(generate.disabled).toBe(false);
    generate.click();
    expect(api.generate).toHaveBeenCalledTimes(1);
  });
  it('rechecks a timed-out export without submitting a second export', () => {
    vi.useFakeTimers();
    const pending = new Subject<'ready'>();
    const { component, api, fixture } = setup({
      exportStatus: vi.fn().mockReturnValueOnce(pending).mockReturnValue(of('ready')),
    });
    component.requestExport();
    vi.advanceTimersByTime(15001);
    expect(component.exportError()).toBe(true);
    expect(component.exportWaiting()).toBe(false);
    expect(pending.observed).toBe(false);
    fixture.detectChanges();
    const buttons: HTMLButtonElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    );
    const recheck = buttons.find((button) =>
      button.textContent?.includes('cohortReports.recheckExport'),
    );
    expect(recheck).toBeDefined();
    recheck?.click();
    vi.advanceTimersByTime(0);
    expect(component.exportJob()?.status).toBe('ready');
    expect(component.exportError()).toBe(false);
    expect(api.export).toHaveBeenCalledTimes(1);
    expect(api.exportStatus).toHaveBeenCalledTimes(2);
    expect(api.read).toHaveBeenCalledTimes(1);
  });
  it('uses a bounded wait without falsely labelling a slow job failed', () => {
    vi.useFakeTimers();
    const { component } = setup();
    component.requestGeneration();
    vi.advanceTimersByTime(120000);
    expect(component.generationWaiting()).toBe(true);
    expect(component.generation()?.status).toBe('processing');
  });
  it('exports and enables protected download only after the export job is ready', () => {
    vi.useFakeTimers();
    const { component, api } = setup({ exportStatus: vi.fn().mockReturnValue(of('ready')) });
    component.requestExport();
    expect(api.download).not.toHaveBeenCalled();
    vi.advanceTimersByTime(0);
    component.download();
    expect(api.download).toHaveBeenCalledWith(id);
  });
  it('hides acquisition data entirely for a vendor even if a broader response attempted to include it', () => {
    const { fixture, component } = setup({}, 'vendor');
    expect(component.snapshot()?.data?.acquisition.registrations.available).toBe(false);
    expect(component.snapshot()?.data?.acquisition.registrations.count).toBeNull();
    expect(fixture.nativeElement.querySelector('.acquisition')).toBeNull();
  });
  it('keeps UTC calendar window boundaries on Sep 1 and Nov 30 in English and Arabic', () => {
    const retained = snapshot();
    retained.period_start = '2026-09-01';
    retained.period_end = '2026-11-30';
    const { fixture, language } = setup({ read: vi.fn().mockReturnValue(of(retained)) });
    for (const locale of ['en', 'ar'] as const) {
      language.set(locale);
      fixture.detectChanges();
      const text = fixture.nativeElement.querySelector('.metadata').textContent;
      expect(text).toContain(formatDate('2026-09-01T00:00:00Z', 'mediumDate', locale, 'UTC'));
      expect(text).toContain(formatDate('2026-11-30T00:00:00Z', 'mediumDate', locale, 'UTC'));
      expect(text).not.toContain(formatDate('2026-08-31T00:00:00Z', 'mediumDate', locale, 'UTC'));
      expect(text).not.toContain(formatDate('2026-11-29T00:00:00Z', 'mediumDate', locale, 'UTC'));
    }
  });
  it('uses reactive Arabic UTC date labels and permission-controlled generate/export actions', () => {
    const { fixture, language, allowed } = setup();
    language.set('ar');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(
      formatDate('2026-03-15T00:00:00Z', 'medium', 'ar', 'UTC'),
    );
    allowed.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.actions button')).toBeNull();
  });
});
