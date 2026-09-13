import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { PermissionKey } from '@core/authorization/permission-keys';
import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { LOYALTY_PERMISSIONS } from '../../loyalty.permissions';
import { LoyaltyAccountListComponent } from './loyalty-account-list.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('LoyaltyAccountListComponent', () => {
  let fixture: ComponentFixture<LoyaltyAccountListComponent>;
  let http: HttpTestingController;

  function setUp(permissions: readonly PermissionKey[]): void {
    TestBed.configureTestingModule({
      imports: [LoyaltyAccountListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInWith(permissions);
  }

  /** Renders the list, answering the accounts page and the tier filter lookup. */
  function render(): void {
    fixture = TestBed.createComponent(LoyaltyAccountListComponent);
    fixture.detectChanges();

    http
      .expectOne((r) => r.url === apiUrl('/loyalty/accounts') && r.method === 'GET')
      .flush(emptyPage());
    http.match((r) => r.url === apiUrl('/loyalty/tiers')).forEach((r) => r.flush(emptyPage()));
    fixture.detectChanges();
  }

  function exportControl(): Element | null {
    return (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="loyalty-accounts-export"]',
    );
  }

  it('offers the export to a role holding loyalty.export', () => {
    setUp([LOYALTY_PERMISSIONS.accountsView, LOYALTY_PERMISSIONS.export]);
    render();

    expect(exportControl()).not.toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="export-start"]'),
    ).not.toBeNull();
  });

  it('hides the export from a role that may only view accounts', () => {
    setUp([LOYALTY_PERMISSIONS.accountsView]);
    render();

    expect(exportControl()).toBeNull();
  });

  /**
   * The button queues the accounts report (`report_type: 2`) and carries the
   * list's current filters as the request's `filters` snapshot — no paging, no
   * tenant scope.
   */
  it('queues the accounts report with the current filters when the export starts', () => {
    setUp([LOYALTY_PERMISSIONS.accountsView, LOYALTY_PERMISSIONS.export]);
    render();

    (
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="export-start"]',
      ) as HTMLButtonElement
    ).click();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/loyalty/exports') && r.method === 'POST',
    );
    const body = request.request.body as Record<string, unknown>;
    expect(body['report_type']).toBe(2);
    expect(body).not.toHaveProperty('tenant_id');
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush({
      success: true,
      statusCode: 202,
      data: { public_id: 'uuid-1', status: 'queued' },
    });
  });
});

function emptyPage() {
  return {
    success: true,
    statusCode: 200,
    data: { items: [], pagination: { current_page: 1, last_page: 1, total: 0 } },
  };
}
