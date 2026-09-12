import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { MyStoreStore } from '@features/my-store/services/my-store.store';
import { SuspensionBannerComponent } from './suspension-banner.component';
import { apiUrl } from '../../../testing/api-url';
import { signInAsOwner, signInWith } from '../../../testing/session.stub';
import { provideTranslateStub } from '../../../testing/translate.stub';

describe('SuspensionBannerComponent', () => {
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [SuspensionBannerComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTranslateStub()],
    });
    http = TestBed.inject(HttpTestingController);
  }

  function render() {
    const fixture = TestBed.createComponent(SuspensionBannerComponent);
    fixture.detectChanges();
    return fixture;
  }

  function banner(fixture: ReturnType<typeof render>): HTMLElement | null {
    return fixture.nativeElement.querySelector('[data-testid="suspension-banner"]');
  }

  it('warns when the platform has suspended the store', () => {
    setUp();
    signInAsOwner();
    const fixture = render();

    http
      .expectOne(apiUrl('/me/suspension-state'))
      .flush(
        envelope({
          status: 'suspended',
          reason: 'Billing overdue',
          remediation: 'Settle the invoice',
        }),
      );
    fixture.detectChanges();

    expect(banner(fixture)).not.toBeNull();
    expect(banner(fixture)?.textContent).toContain('Settle the invoice');
  });

  it('shows nothing for an active store', () => {
    setUp();
    signInAsOwner();
    const fixture = render();

    http
      .expectOne(apiUrl('/me/suspension-state'))
      .flush(envelope({ status: 'active', reason: null, remediation: null }));
    fixture.detectChanges();

    expect(banner(fixture)).toBeNull();
  });

  /** A banner that flashes on every cold start is one the operator learns to ignore. */
  it('shows nothing while the answer is still unknown', () => {
    setUp();
    signInAsOwner();
    const fixture = render();

    expect(banner(fixture)).toBeNull();
    http.expectOne(apiUrl('/me/suspension-state')).flush(envelope({ status: 'active' }));
  });

  /**
   * This is a warning, not a feature: a failed check must not put an error in
   * front of the operator on every page load.
   */
  it('stays silent when the check fails', () => {
    setUp();
    signInAsOwner();
    const fixture = render();

    http
      .expectOne(apiUrl('/me/suspension-state'))
      .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(banner(fixture)).toBeNull();
    expect(TestBed.inject(MyStoreStore).isSuspended()).toBe(false);
  });

  /** The endpoint is gated; asking without the key buys a 403 on every page. */
  it('does not ask at all without the store-read permission', () => {
    setUp();
    signInWith(['dashboard.show']);
    render();

    http.expectNone(() => true);
  });
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}
