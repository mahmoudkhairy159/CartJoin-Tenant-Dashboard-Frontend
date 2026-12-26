import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { ReportsApiService } from '../../services/reports-api.service';
import { TranslateService } from '@ngx-translate/core';
import { signal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { provideTranslateService } from '@ngx-translate/core';
import EN from '../../../../../../public/i18n/en.json';
import AR from '../../../../../../public/i18n/ar.json';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { REPORT_PERMISSIONS } from '../../reports.permissions';
import { ReportViewComponent } from './report-view.component';
import { provideActivatedRouteStub } from '../../../../../testing/activated-route.stub';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

/**
 * An unregistered `:type` answers 200 `available: false` server-side, which is
 * indistinguishable from a real report nobody has generated. Coercing the
 * segment to `revenue` made the address bar disagree with the screen, so the
 * union is checked first and the unknown type is named.
 */
describe('ReportViewComponent — unknown report type', () => {
  let fixture: ComponentFixture<ReportViewComponent>;
  let http: HttpTestingController;

  function setUp(type: string): void {
    TestBed.configureTestingModule({
      imports: [ReportViewComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        provideActivatedRouteStub({ type }),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInWith([REPORT_PERMISSIONS.show]);

    fixture = TestBed.createComponent(ReportViewComponent);
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  it('names an unknown type instead of silently rendering revenue', () => {
    setUp('not-a-report');

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="report-unknown-type"]')).not.toBeNull();
    // And it asks the API for nothing: there is no such report to fetch.
    http.expectNone(() => true);
  });

  it('keeps the period controls usable on the unknown-type screen', () => {
    setUp('not-a-report');

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="report-period-control"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="report-from"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="report-to"]')).not.toBeNull();

    // Changing one must not fire a request for a type the generators do not know.
    host.querySelector<HTMLButtonElement>('[data-testid="report-period-monthly"]')?.click();
    fixture.detectChanges();
    http.expectNone(() => true);
  });

  it('loads the report for a known type', () => {
    setUp('revenue');

    const request = http.expectOne((r) => r.url.includes('reports/revenue'));
    request.flush({
      success: true,
      statusCode: 200,
      data: { report_type: 'revenue', available: false, reason: 'not_yet_available' },
    });
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="report-unknown-type"]'),
    ).toBeNull();
  });
});

describe('ReportViewComponent — private export download', () => {
  let fixture: ComponentFixture<ReportViewComponent>;
  let http: HttpTestingController;
  const jobId = '11111111-1111-4111-8111-111111111111';

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [ReportViewComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        provideActivatedRouteStub({ type: 'revenue' }),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInWith([REPORT_PERMISSIONS.show, REPORT_PERMISSIONS.export]);

    fixture = TestBed.createComponent(ReportViewComponent);
    fixture.detectChanges();
    http
      .expectOne((r) => r.url.includes('reports/revenue'))
      .flush({
        success: true,
        statusCode: 200,
        data: { report_type: 'revenue', available: true, data: { paid_total: '10.00' } },
      });
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function testId(id: string): HTMLElement | null {
    return host().querySelector(`[data-testid="${id}"]`);
  }

  /** Lets `timer(0, POLL_INTERVAL_MS)` deliver its first tick. */
  function tick(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  it('offers a download button — never an anchor — once the job is ready', async () => {
    setUp();

    (testId('export-report') as HTMLButtonElement).click();
    const queued = http.expectOne((r) => r.url.includes('reports/revenue/export'));
    queued.flush({ success: true, statusCode: 200, data: { job_id: jobId } });
    // The poll is a `timer(0, …)` — its first tick is asynchronous.
    await tick();
    const poll = http.expectOne((r) => r.url.includes(`reports/exports/${jobId}`));
    poll.flush({
      success: true,
      statusCode: 200,
      data: { status: 'ready', expires_at: '2026-11-20T10:00:00+00:00' },
    });
    fixture.detectChanges();

    const download = testId('report-export-download') as HTMLButtonElement | null;
    expect(download).not.toBeNull();
    // No server-named URL and no public anchor anywhere in the status area.
    expect(host().querySelector('a[target="_blank"]')).toBeNull();
    expect(testId('report-export-status')?.textContent).not.toContain('http');

    // The artifact is fetched by job id on the fixed authenticated path.
    download?.click();
    const file = http.expectOne((r) => r.url.includes(`reports/exports/${jobId}/download`));
    expect(file.request.responseType).toBe('blob');
    file.flush(new Blob(['{}'], { type: 'application/json' }));
  });

  it('drops a finished export when the period changes so no stale artifact is offered', async () => {
    setUp();

    (testId('export-report') as HTMLButtonElement).click();
    http
      .expectOne((r) => r.url.includes('reports/revenue/export'))
      .flush({
        success: true,
        statusCode: 200,
        data: { job_id: jobId },
      });
    await tick();
    http
      .expectOne((r) => r.url.includes(`reports/exports/${jobId}`))
      .flush({
        success: true,
        statusCode: 200,
        data: { status: 'ready', expires_at: '2026-11-20T10:00:00+00:00' },
      });
    fixture.detectChanges();
    expect(testId('report-export-download')).not.toBeNull();

    (testId('report-period-monthly') as HTMLButtonElement).click();
    // The reset also re-reads the snapshot for the new period.
    http
      .expectOne((r) => r.url.includes('reports/revenue'))
      .flush({
        success: true,
        statusCode: 200,
        data: { report_type: 'revenue', available: true, data: {} },
      });
    fixture.detectChanges();

    // The queued job froze the old period; the ready artifact must vanish and
    // no further poll may fire for it.
    expect(testId('report-export-download')).toBeNull();
    expect(testId('report-export-status')).toBeNull();
  });
});

describe('Localized financial report snapshots', () => {
  async function render(
    locale: 'en' | 'ar',
    type: 'profit' | 'revenue',
    data: Record<string, unknown>,
  ) {
    await TestBed.configureTestingModule({
      imports: [ReportViewComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateService({ lang: 'en' }),
        {
          provide: I18nService,
          useFactory: (translations: TranslateService) => ({
            language: signal(locale),
            catalogueVersion: signal(0),
            instant: (key: string) => translations.instant(key),
          }),
          deps: [TranslateService],
        },
        {
          provide: ReportsApiService,
          useValue: {
            read: () =>
              of({
                report_type: type,
                available: true,
                data,
              }),
          },
        },

        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ type })),
            queryParamMap: of(convertToParamMap({})),
            queryParams: of({}),
            snapshot: {
              paramMap: convertToParamMap({ type }),
              queryParamMap: convertToParamMap({}),
            },
          },
        },
      ],
    }).compileComponents();
    const translations = TestBed.inject(TranslateService);
    translations.setTranslation('en', EN);
    translations.setTranslation('ar', AR);
    translations.use(locale);
    signInWith(['reports.show']);
    const fixture = TestBed.createComponent(ReportViewComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it.each(['en', 'ar'] as const)(
    'keeps %s revenue in its currency and labels payment and refund amounts',
    async (locale) => {
      const host = await render(locale, 'revenue', {
        paid_total: '105.00',
        refunded_total: '10.25',
        net_revenue: '94.75',
        payment_count: 4,
        by_currency: [
          {
            currency_id: 1,
            currency_code: 'EGP',
            paid_total: '100.00',
            payment_count: 3,
            gross_by_provider: { bank_transfer: '45.25', paymob: '54.75' },
            refunded_total: '3.00',
            refunded_by_rail: { external: '0.00', wallet: '2.00', gift_card: '1.00' },
            net_revenue: '97.00',
            net_external: '100.00',
          },
          {
            currency_id: 2,
            currency_code: 'USD',
            paid_total: '5.00',
            payment_count: 1,
            gross_by_provider: [],
            refunded_total: '7.25',
            refunded_by_rail: { external: '7.25', wallet: '0.00', gift_card: '0.00' },
            net_revenue: '-2.25',
            net_external: '-2.25',
          },
        ],
      });
      const ar = locale === 'ar';
      const table = host.querySelector('table');
      expect(table?.getAttribute('aria-label')).toBe(
        ar ? 'الإيرادات حسب العملة' : 'Revenue by currency',
      );
      expect(table?.textContent).toContain(
        ar ? 'صافي المدفوعات الخارجية' : 'Net external payments',
      );
      const rows = [...(table?.querySelectorAll('tbody tr') ?? [])];
      expect(rows).toHaveLength(2);
      const egp = rows[0]?.textContent;
      expect(egp).toContain('EGP');
      expect(egp).toContain(ar ? 'تحويل بنكي' : 'Bank transfer');
      expect(egp).toMatch(/(?:تحويل بنكي|Bank transfer)\s+45\.25/);
      expect(egp).toContain(ar ? 'بطاقة هدايا' : 'Gift card');
      expect(egp).toContain(ar ? 'المحفظة' : 'Wallet');
      expect(egp).toContain('2.00');
      expect(egp).not.toContain('{');
      expect(rows[1]?.textContent).toContain('USD');
      expect(rows[1]?.textContent).toContain('-2.25');
      expect(
        [...rows[1]!.querySelectorAll('bdi[dir=ltr]')].some(
          (value) => value.textContent?.trim() === '-2.25',
        ),
      ).toBe(true);
      expect(rows[1]?.textContent).not.toContain('45.25');
      expect(rows[1]?.textContent).not.toContain('[]');
      for (const mixed of ['105.00', '10.25', '94.75']) {
        expect(host.textContent).not.toContain(mixed);
      }
      expect(host.textContent).toContain(ar ? 'عدد المدفوعات' : 'Payments');
    },
  );

  it('retains a retired provider and identifies a single currency without a code', async () => {
    const host = await render('en', 'revenue', {
      paid_total: '17.95',
      by_currency: [
        {
          currency_id: 37,
          currency_code: null,
          paid_total: '17.95',
          payment_count: 1,
          gross_by_provider: { legacy_method: '17.95' },
          refunded_total: '0.00',
          refunded_by_rail: {},
          net_revenue: '17.95',
          net_external: '17.95',
        },
      ],
    });
    const row = host.querySelector('tbody tr');
    expect(row?.textContent).toContain('#37');
    expect(row?.textContent).toContain('legacy method');
    expect(row?.textContent).toContain('17.95');
    expect(row?.textContent).not.toContain('[object Object]');
    expect(row?.textContent).not.toContain('reports.');
  });

  it('keeps legacy revenue without a currency breakdown', async () => {
    const host = await render('en', 'revenue', { paid_total: '122.50' });
    expect(host.textContent).toContain('122.50');
    expect(host.querySelector('table')).toBeNull();
  });

  it.each(['en', 'ar'] as const)(
    'renders %s fee reversals, signed manual balance and recorded transfers by currency',
    async (locale) => {
      const host = await render(locale, 'profit', {
        currency_rows: [
          {
            currency_id: 1,
            currency_code: 'EGP',
            net_commission: '8.00',
            commission_adjustments: '-2.00',
            manual_vendor_adjustments: '-4.25',
            pending_refund_effect_count: 0,
            vendor_paid: '40.00',
          },
          {
            currency_id: 2,
            currency_code: 'USD',
            net_commission: null,
            commission_adjustments: '0.00',
            manual_vendor_adjustments: '1.75',
            pending_refund_effect_count: 1,
            vendor_paid: '13.20',
          },
        ],
      });
      const labels = (locale === 'ar' ? AR : EN).reports.metrics;
      const table = host.querySelector('table');
      expect(table?.getAttribute('aria-label')).toBe(labels.currency_rows);
      expect(table?.textContent).toContain(labels.commission_adjustments);
      expect(table?.textContent).toContain(labels.manual_vendor_adjustments);
      expect(table?.textContent).toContain(labels.vendor_paid);
      expect(table?.textContent).toContain(labels.pending_refund_effect_count);
      const rows = [...(table?.querySelectorAll('tbody tr') ?? [])];
      expect(rows).toHaveLength(2);
      expect(rows[0]?.textContent).toContain('EGP');
      expect(rows[0]?.textContent).toContain('-4.25');
      expect(rows[0]?.textContent).toContain('40.00');
      expect(rows[1]?.textContent).toContain('USD');
      expect(rows[1]?.textContent).toContain('1.75');
      expect(rows[1]?.textContent).toContain('13.20');
      expect(rows[1]?.textContent).not.toContain('8.00');
      const basis = host.querySelector('[data-testid="profit-basis"]');
      expect(basis?.textContent).toContain(
        locale === 'en'
          ? 'Statement movement excludes carried balances.'
          : 'لا تشمل حركة الكشف الأرصدة المرحلة.',
      );
    },
  );
});
