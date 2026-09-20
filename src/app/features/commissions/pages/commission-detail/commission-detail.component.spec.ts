import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { CommissionDetailComponent } from './commission-detail.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('CommissionDetailComponent', () => {
  let fixture: ComponentFixture<CommissionDetailComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [CommissionDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: '9' })),
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({ id: '9' }) },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
  }

  function expectShow() {
    return http.expectOne((r) => r.url === apiUrl('/commissions/9') && r.method === 'GET');
  }

  it('shows the loading block on the first read', () => {
    setUp();
    fixture = TestBed.createComponent(CommissionDetailComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('loading');
    expect(fixture.nativeElement.querySelector('app-loading-block')).not.toBeNull();

    expectShow().flush({ success: true, statusCode: 200, data: commission() });
  });

  /**
   * The reason this spec exists: a re-read of the commission already on screen
   * dims the body instead of collapsing it back into the loading block.
   */
  it('keeps the commission on screen while it refreshes', () => {
    setUp();
    fixture = TestBed.createComponent(CommissionDetailComponent);
    fixture.detectChanges();
    expectShow().flush({ success: true, statusCode: 200, data: commission() });
    fixture.detectChanges();

    fixture.componentInstance.reload();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).toBeNull();
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(true);
    // The order item row is still rendered, so the body was dimmed, not dropped.
    expect(fixture.nativeElement.textContent).toContain('#77');

    expectShow().flush({ success: true, statusCode: 200, data: commission() });
    fixture.detectChanges();

    expect(fixture.componentInstance.refreshing()).toBe(false);
    expect(fixture.componentInstance.status()).toBe('ready');
  });
});

/** Money stays a string end to end, exactly as the backend sends it. */
function commission(): Record<string, unknown> {
  return {
    id: 9,
    order_id: 31,
    order_item_id: 77,
    vendor_id: 4,
    currency_id: 1,
    gross_amount: '100.00',
    commission_base_amount: '100.00',
    commission_amount: '10.00',
    commission_percentage: '10.00',
    commission_type: null,
    commission_value: '10.00',
    commission_rule_id: null,
    resolution_source: null,
    resolution_trace: null,
    base_components: null,
    status: 1,
    status_label: 'Captured',
    settled_at: null,
    created_at: '2026-02-01T09:00:00.000000Z',
  };
}
