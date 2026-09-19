import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ShippingRateFormComponent } from './shipping-rate-form.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('ShippingRateFormComponent', () => {
  let fixture: ComponentFixture<ShippingRateFormComponent>;
  let http: HttpTestingController;

  function setUp(params: Record<string, string> = {}): void {
    TestBed.configureTestingModule({
      imports: [ShippingRateFormComponent],
      providers: [
        provideRouter([{ path: 'shipping-rates', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap(params)),
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
  }

  /**
   * Nothing reparents a rate, so on edit the picker is replaced by the parent
   * method's name — which still has to reach the method's own page.
   */
  it('links the locked method name to the method it belongs to', () => {
    setUp({ id: '5' });
    fixture = TestBed.createComponent(ShippingRateFormComponent);
    fixture.detectChanges();

    http
      .expectOne((r) => r.url === apiUrl('/shipping/rates/5') && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: rate() });
    fixture.detectChanges();

    expect(fixture.componentInstance.lockedMethodName()).toBe('Standard');
    expect(fixture.componentInstance.lockedMethodId()).toBe(3);

    const link = fixture.nativeElement.querySelector(
      '[data-testid="shipping-rate-method-locked"] a',
    ) as HTMLAnchorElement | null;
    expect(link?.getAttribute('href')).toBe('/shipping-methods/3');
  });
});

function rate() {
  return {
    id: 5,
    tenant_id: 1,
    shipping_method_id: 3,
    rate: '10.00',
    is_free: false,
    min_order_amount: null,
    max_order_amount: null,
    min_weight: null,
    max_weight: null,
    shipping_method: { id: 3, name: 'Standard' },
    created_at: null,
    updated_at: null,
  };
}
