import { formatDate } from '@angular/common';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { EMPTY, Subject, of, throwError } from 'rxjs';
import { I18nService } from '@core/i18n/i18n.service';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';

import '@core/i18n/app-locale';
import EN from '../../../../../public/i18n/en.json';
import AR from '../../../../../public/i18n/ar.json';
import HTTP from './lifecycle-http.fixture.json';
import { LifecycleApiService } from './lifecycle-api.service';
import { LifecycleReportComponent } from './lifecycle-report.component';
import { LifecycleSnapshot, parseSnapshot } from './lifecycle.model';
const id = '11111111-1111-4111-8111-111111111111';
const snapshot = () => parseSnapshot(HTTP.data, 'tenant');
const missing = () =>
  parseSnapshot(
    {
      report_type: 'merchant-lifecycle',
      available: false,
      reason: 'not_generated',
      generation: null,
    },
    'tenant',
  );
describe('Merchant lifecycle staff workflow', () => {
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
        { provide: LifecycleApiService, useValue: api },
        { provide: I18nService, useValue: { language: language.asReadonly() } },
        { provide: SessionStore, useValue: { tenantAdmin: signal(null) } },
        { provide: PermissionService, useValue: { hasAny: () => allowed() } },
      ],
    });
    const fixture = TestBed.createComponent(LifecycleReportComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, api, language, allowed };
  }
  afterEach(() => vi.useRealTimers());
  it.each(['en', 'ar'] as const)(
    'renders actual %s merchant-progress loading/error translations and canonical-offer caveat',
    (locale) => {
      const pending = new Subject<LifecycleSnapshot>();
      const { fixture, language } = setup({ read: vi.fn().mockReturnValue(pending) });
      const translations = TestBed.inject(TranslateService);
      const catalog = locale === 'en' ? EN : AR;
      translations.setTranslation(locale, catalog);
      translations.use(locale);
      language.set(locale);
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain(
        locale === 'en'
          ? 'Loading the saved merchant-progress snapshot…'
          : 'جارٍ تحميل لقطة تقدّم التجار المحفوظة…',
      );
      expect(fixture.nativeElement.textContent).not.toMatch(
        /order-operations snapshot|shopping-funnel snapshot|لقطة عمليات الطلبات|لقطة مراحل التسوق/,
      );
      pending.error(Error('offline'));
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain(
        locale === 'en'
          ? 'Unable to read a supported merchant-progress snapshot. Check the selected months and your access.'
          : 'تعذرت قراءة لقطة مدعومة لتقدّم التجار. راجع الأشهر المختارة وصلاحيات الوصول.',
      );
      expect(catalog.merchantLifecycle.activationLimits).toContain(
        locale === 'en'
          ? 'Checkout still checks stock and payment separately.'
          : 'ما زال إتمام الشراء يتحقق من المخزون والدفع بصورة مستقلة.',
      );
    },
  );
  it('renders the seven independent sections using actual guarded serialized aggregate fixtures', () => {
    const { fixture, component } = setup();
    expect(component.error()).toBe(false);
    expect(fixture.nativeElement.querySelectorAll('section').length).toBe(7);
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('merchantLifecycle.sections.applications');
    expect(text).toContain('merchantLifecycle.sections.activation');
    expect(text).toContain('merchantLifecycle.sections.billing_recovery');
    expect(text).toContain('merchantLifecycle.milestones.complete_dispatch');
    expect(text).toContain('merchantLifecycle.milestones.complete_delivery');
    expect(text).not.toContain('provider_reference');
    expect(text).not.toContain('review_notes');
  });
  it('keeps current setup distinct from recorded milestones and renders both retention denominator definitions without another API read', () => {
    const { fixture, component, api } = setup();
    expect(fixture.nativeElement.textContent).toContain('merchantLifecycle.activationLimits');
    expect(fixture.nativeElement.textContent).toContain('merchantLifecycle.activityDefinition');
    component.retentionMode.set('repeat');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('merchantLifecycle.repeatDefinition');
    expect(api.read).toHaveBeenCalledOnce();
  });
  it('distinguishes missing snapshots from failed reads and never auto-generates', () => {
    const { fixture, component, api } = setup({ read: vi.fn().mockReturnValue(of(missing())) });
    expect(fixture.nativeElement.textContent).toContain('merchantLifecycle.missing');
    expect(api.generate).not.toHaveBeenCalled();
    api.read.mockReturnValue(throwError(() => Error('offline')));
    component.load();
    fixture.detectChanges();
    expect(component.error()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('merchantLifecycle.error');
  });
  it('cancels prior month-window requests and ignores their late snapshots', () => {
    const former = new Subject<LifecycleSnapshot>();
    const { component, api } = setup({ read: vi.fn().mockReturnValue(former) });
    api.read.mockReturnValue(of(missing()));
    component.fromMonth.set('2026-01');
    component.toMonth.set('2026-06');
    component.apply();
    former.next(snapshot());
    expect(component.snapshot()?.available).toBe(false);
    expect(api.read).toHaveBeenLastCalledWith({ from_month: '2026-01', to_month: '2026-06' });
  });
  it('defaults through current UTC month and permits current-month partial selection', () => {
    const { component, api } = setup();
    expect(component.toMonth()).toBe(component.maxMonth);
    component.fromMonth.set(component.maxMonth);
    component.apply();
    expect(component.rangeError()).toBe(false);
    expect(api.read).toHaveBeenLastCalledWith({
      from_month: component.maxMonth,
      to_month: component.maxMonth,
    });
  });
  it('blocks dirty, invalid, overlong and future month commands', () => {
    const { component, api } = setup();
    component.fromMonth.set('2026-13');
    component.requestGeneration();
    component.requestExport();
    expect(api.generate).not.toHaveBeenCalled();
    expect(api.export).not.toHaveBeenCalled();
    component.apply();
    expect(component.rangeError()).toBe(true);
    expect(component.snapshot()).toBeNull();
    component.fromMonth.set('2025-01');
    component.toMonth.set('2026-01');
    component.apply();
    expect(component.rangeError()).toBe(true);
    component.fromMonth.set('2099-01');
    component.toMonth.set('2099-02');
    component.apply();
    expect(component.applied()).toBeNull();
  });
  it('restores queued durable work and cancels polling when the month selection changes', () => {
    vi.useFakeTimers();
    const queued = { ...missing(), generation: { id, status: 'queued' as const } };
    const { component, api } = setup({ read: vi.fn().mockReturnValue(of(queued)) });
    vi.advanceTimersByTime(0);
    expect(api.generationStatus).toHaveBeenCalledWith(id);
    api.read.mockReturnValue(of(missing()));
    component.fromMonth.set('2026-01');
    component.toMonth.set('2026-06');
    component.apply();
    const previous = api.generationStatus.mock.calls.length;
    vi.advanceTimersByTime(9000);
    expect(api.generationStatus.mock.calls.length).toBe(previous);
  });
  it('does not reset an exhausted failed work item or poll it as a retry', () => {
    const { component, api } = setup({
      generate: vi.fn().mockReturnValue(of({ id, status: 'failed' })),
    });
    component.requestGeneration();
    expect(component.generation()?.status).toBe('failed');
    expect(api.generationStatus).not.toHaveBeenCalled();
  });
  it('does not cancel a slow status request on every interval tick', () => {
    vi.useFakeTimers();
    const status = new Subject<'processing' | 'ready'>();
    const { component, api } = setup({ generationStatus: vi.fn().mockReturnValue(status) });
    component.requestGeneration();
    vi.advanceTimersByTime(9000);
    expect(api.generationStatus).toHaveBeenCalledOnce();
    status.next('ready');
    expect(api.read).toHaveBeenCalledTimes(2);
  });
  it('labels status timeouts as read errors, not a terminal work failure', () => {
    vi.useFakeTimers();
    const { component } = setup({ generationStatus: vi.fn().mockReturnValue(new Subject()) });
    component.requestGeneration();
    vi.advanceTimersByTime(16000);
    expect(component.generationError()).toBe(true);
    expect(component.generation()?.status).toBe('queued');
  });
  it('bounds status waiting and downloads only a ready known private export', () => {
    vi.useFakeTimers();
    const { component, api } = setup();
    component.requestGeneration();
    vi.advanceTimersByTime(120000);
    expect(component.generationWaiting()).toBe(true);
    component.download();
    expect(api.download).not.toHaveBeenCalled();
    api.exportStatus.mockReturnValue(of('ready'));
    component.requestExport();
    vi.advanceTimersByTime(0);
    component.download();
    expect(api.download).toHaveBeenCalledWith(id);
  });
  it('keeps saved UTC calendar boundaries across ENAR locale changes and hides unauthorized commands', () => {
    const { fixture, language, allowed } = setup();
    for (const locale of ['en', 'ar'] as const) {
      language.set(locale);
      fixture.detectChanges();
      const text = fixture.nativeElement.querySelector('.metadata').textContent;
      expect(text).toContain(
        formatDate(HTTP.data.period_start + 'T00:00:00Z', 'mediumDate', locale, 'UTC'),
      );
      expect(text).toContain(
        formatDate(HTTP.data.period_end + 'T00:00:00Z', 'mediumDate', locale, 'UTC'),
      );
    }
    allowed.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.actions button')).toBeNull();
  });
  it.each(['en', 'ar'] as const)(
    'keeps %s applied subscription term separate from access restoration',
    (locale) => {
      const { fixture, language } = setup();
      const translations = TestBed.inject(TranslateService),
        catalog = locale === 'en' ? EN : AR;
      translations.setTranslation(locale, catalog);
      translations.use(locale);
      language.set(locale);
      fixture.detectChanges();
      expect(catalog.merchantLifecycle.episodeFields.service_restored).toBe(
        locale === 'en' ? 'Subscription term applied' : 'تطبيق مدة الاشتراك',
      );
      expect(catalog.merchantLifecycle.billingEvents.service_restored).toBe(
        locale === 'en' ? 'Service access restored' : 'استعادة الوصول إلى الخدمة',
      );
      const helper = fixture.nativeElement.querySelector('[data-testid="billing-term-basis"]');
      expect(helper?.textContent).toContain(
        locale === 'en'
          ? 'Administrative suspension can still block access'
          : 'قد يستمر التعليق الإداري في منع الوصول',
      );
    },
  );
});
