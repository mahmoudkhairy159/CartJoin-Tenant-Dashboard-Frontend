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
