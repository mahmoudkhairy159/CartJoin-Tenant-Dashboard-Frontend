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

describe('Profit fee/balance semantics with real localized catalogs', () => {
  it.each(['en', 'ar'] as const)(
    'renders %s fee reversals, signed manual balance and subtotal explanation separately',
    async (locale) => {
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
                  report_type: 'profit',
                  available: true,
                  data: {
                    net_commission: '8.00',
                    platform_profit: '8.00',
                    tenant_profit: '20.00',
                    first_party_sales: '12.00',
                    commission_adjustments: '-2.00',
                    vendor_payable: '92.00',
                    manual_vendor_adjustments: '-4.25',
                    manual_vendor_adjustment_count: 2,
                  },
                }),
            },
          },

          {
            provide: ActivatedRoute,
            useValue: {
              paramMap: of(convertToParamMap({ type: 'profit' })),
              queryParamMap: of(convertToParamMap({})),
              queryParams: of({}),
              snapshot: {
                paramMap: convertToParamMap({ type: 'profit' }),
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
      const text = fixture.nativeElement.textContent as string;
      expect(text).toContain(
        locale === 'en' ? 'Automatic commission fee reversals' : 'عكس رسوم العمولة التلقائي',
      );
      expect(text).toContain(
        locale === 'en' ? 'Manual vendor balance adjustments' : 'تسويات رصيد المورد اليدوية',
      );
      expect(text).toContain('-4.25');
      const basis = fixture.nativeElement.querySelector('[data-testid="profit-basis"]');
      expect(basis?.textContent).toContain(
        locale === 'en'
          ? 'not a cash balance or payment instruction'
          : 'ليست رصيدًا نقديًا أو أمرًا بالدفع',
      );
      expect(text).not.toContain('manual_vendor_adjustments');
      expect(basis?.textContent).toContain(
        locale === 'en'
          ? 'Product costs and operating costs are not deducted'
          : 'لا تُخصم منها تكلفة البضائع أو تكاليف التشغيل',
      );
      expect(text).toContain(locale === 'en' ? 'Recorded platform fees' : 'رسوم المنصة المسجلة');
      expect(text).toContain(
        locale === 'en' ? 'Store contribution before costs' : 'مساهمة المتجر قبل التكاليف',
      );
    },
  );
});
