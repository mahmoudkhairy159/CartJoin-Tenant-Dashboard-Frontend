import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { InventoryAdjustmentDetailComponent } from './inventory-adjustment-detail.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('InventoryAdjustmentDetailComponent', () => {
  let fixture: ComponentFixture<InventoryAdjustmentDetailComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [InventoryAdjustmentDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: '5' })),
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({ id: '5' }) },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
  }

  /**
   * The location lookup fires alongside the record read and is best-effort, so
   * it is matched separately and never asserted on.
   */
  function expectShow() {
    return http.expectOne(
      (r) => r.url === apiUrl('/inventory/adjustments/5') && r.method === 'GET',
    );
  }

  it('shows the loading block on the first read', () => {
    setUp();
    fixture = TestBed.createComponent(InventoryAdjustmentDetailComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('loading');
    expect(fixture.nativeElement.querySelector('app-loading-block')).not.toBeNull();

    expectShow().flush({ success: true, statusCode: 200, data: adjustment() });
  });

  /**
   * The reason this spec exists: a re-read of the adjustment already on screen
   * dims the body instead of collapsing it back into the loading block, so the
   * lines stay readable.
   */
  it('keeps the adjustment and its lines on screen while it refreshes', () => {
    setUp();
    fixture = TestBed.createComponent(InventoryAdjustmentDetailComponent);
    fixture.detectChanges();
    expectShow().flush({ success: true, statusCode: 200, data: adjustment() });
    fixture.detectChanges();

    fixture.componentInstance.reload();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).toBeNull();
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(true);
    expect(fixture.nativeElement.querySelector('app-data-table')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('#901');

    expectShow().flush({ success: true, statusCode: 200, data: adjustment() });
    fixture.detectChanges();

    expect(fixture.componentInstance.refreshing()).toBe(false);
    expect(fixture.componentInstance.status()).toBe('ready');
  });
});

function adjustment(): Record<string, unknown> {
  return {
    id: 5,
    tenant_id: 1,
    location_id: 3,
    reason: 'Cycle count',
    notes: null,
    status: { value: 1, label: 'Applied' },
    items: [
      { id: 1, variant_id: 901, quantity_before: 10, quantity_change: -2, quantity_after: 8 },
      { id: 2, variant_id: 902, quantity_before: 4, quantity_change: 6, quantity_after: 10 },
    ],
    created_at: '2026-02-01T09:00:00.000000Z',
    updated_at: null,
  };
}
