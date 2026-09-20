import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { AUDIT_LOG_PERMISSIONS } from '../../audit-logs.permissions';
import { AuditLogListComponent } from './audit-log-list.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

/**
 * `AuditLogFilter::dateRange` is implemented and the controller forwards it, so
 * the screen offers it — and must send it as the two-element query array the
 * filter requires, since anything else is silently ignored server-side.
 */
describe('AuditLogListComponent — recorded-between filter', () => {
  let fixture: ComponentFixture<AuditLogListComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AuditLogListComponent],
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInWith([AUDIT_LOG_PERMISSIONS.show]);

    fixture = TestBed.createComponent(AuditLogListComponent);
    fixture.detectChanges();
    http.expectOne((r) => r.url === apiUrl('audit-logs')).flush(emptyPage());
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('renders a date-range control in the filters popover', () => {
    const pill = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '.filter-bar__pill--filters',
    );
    expect(pill).not.toBeNull();
    pill?.click();
    fixture.detectChanges();

    const input = document.querySelector<HTMLInputElement>('input[id$="-dateRange"]');
    expect(input).not.toBeNull();
    // Dates read left to right in Arabic too.
    expect(input?.getAttribute('dir')).toBe('ltr');
    expect(input?.getAttribute('placeholder')).toBe('auditLogs.filters.dateRangePlaceholder');
  });

  it('sends a range from the URL as dateRange[0]/dateRange[1]', async () => {
    await TestBed.inject(Router).navigate([], {
      queryParams: { dateRange: ['2026-08-01', '2026-08-31'] },
    });
    fixture.detectChanges();

    const request = http.expectOne((r) => r.url === apiUrl('audit-logs'));
    expect(request.request.params.get('dateRange[0]')).toBe('2026-08-01');
    expect(request.request.params.get('dateRange[1]')).toBe('2026-08-31');
    expect(request.request.params.has('dateRange')).toBe(false);
    request.flush(emptyPage());
  });
});

function emptyPage() {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: [],
      pagination: { total: 0, per_page: 15, current_page: 1, last_page: 1, from: null, to: null },
    },
  };
}
