import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ShippingMethodType } from '@domain/enums/shipping-method-type';
import { ShippingMethodFormComponent } from './shipping-method-form.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('ShippingMethodFormComponent', () => {
  let fixture: ComponentFixture<ShippingMethodFormComponent>;
  let http: HttpTestingController;

  function setUp(
    params: Record<string, string> = {},
    queryParams: Record<string, string> = {},
  ): void {
    TestBed.configureTestingModule({
      imports: [ShippingMethodFormComponent],
      providers: [
        provideRouter([{ path: 'shipping-methods', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap(params)),
            snapshot: { queryParamMap: convertToParamMap(queryParams) },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
  }

  function render(): void {
    fixture = TestBed.createComponent(ShippingMethodFormComponent);
    fixture.detectChanges();
  }

  /**
   * The reason this spec exists. A method is created **under its zone**, and
   * `shipping_zone_id` is not an accepted body key on either verb — sending it
   * would be ignored at best.
   */
  it('creates under the zone path and keeps the zone out of the body', () => {
    setUp();
    render();

    fixture.componentInstance.form.patchValue({
      shipping_zone_id: 4,
      name: 'Standard',
      type: ShippingMethodType.FLAT_RATE,
    });
    fixture.componentInstance.submit();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/shipping/zones/4/methods') && r.method === 'POST',
    );
    const body = request.request.body as Record<string, unknown>;

    expect(body['name']).toBe('Standard');
    expect(Object.keys(body)).not.toContain('shipping_zone_id');
    expect(Object.keys(body)).not.toContain('tenant_id');

    request.flush({ success: true, statusCode: 201, data: null });
  });

  /** `?shippingZoneId=` is how a zone's Methods tab carries its zone through. */
  it('starts on the zone named in the query string', () => {
    setUp({}, { shippingZoneId: '7' });
    render();

    expect(fixture.componentInstance.form.controls.shipping_zone_id.value).toBe(7);
  });

  it('ignores a query-string zone that is not a positive integer', () => {
    setUp({}, { shippingZoneId: 'nope' });
    render();

    expect(fixture.componentInstance.form.controls.shipping_zone_id.value).toBeNull();
  });

  /** No route reparents a method, so the zone is locked once it exists. */
  it('locks the zone on edit and updates on the flat path', () => {
    setUp({ id: '9' });
    render();

    http
      .expectOne((r) => r.url === apiUrl('/shipping/methods/9') && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: method() });
    fixture.detectChanges();

    expect(fixture.componentInstance.form.controls.shipping_zone_id.disabled).toBe(true);
    expect(fixture.componentInstance.lockedZoneName()).toBe('Gulf');
    // Locked, but still navigable: the name links back to the parent zone.
    expect(fixture.componentInstance.lockedZoneId()).toBe(4);
    const link = fixture.nativeElement.querySelector(
      '[data-testid="shipping-method-zone-locked"] a',
    ) as HTMLAnchorElement | null;
    expect(link?.getAttribute('href')).toBe('/shipping-zones/4');

    fixture.componentInstance.form.patchValue({ name: 'Express' });
    fixture.componentInstance.submit();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/shipping/methods/9') && r.method === 'PUT',
    );
    expect(Object.keys(request.request.body as object)).not.toContain('shipping_zone_id');

    request.flush({ success: true, statusCode: 200, data: null });
  });

  /** Blank optional text is `null`, which is what "unset" means server-side. */
  it('sends an untouched carrier and description as null', () => {
    setUp();
    render();

    fixture.componentInstance.form.patchValue({
      shipping_zone_id: 4,
      name: 'Standard',
      type: ShippingMethodType.FREE,
    });
    fixture.componentInstance.submit();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/shipping/zones/4/methods') && r.method === 'POST',
    );
    const body = request.request.body as Record<string, unknown>;

    expect(body['carrier']).toBeNull();
    expect(body['description']).toBeNull();

    request.flush({ success: true, statusCode: 201, data: null });
  });

  // No `http.verify()`: the zone picker fetches its feed as soon as it renders.
});

function method() {
  return {
    id: 9,
    tenant_id: 1,
    shipping_zone_id: 4,
    name: 'Standard',
    description: null,
    type: ShippingMethodType.FLAT_RATE,
    type_label: 'Flat rate',
    is_active: true,
    sort_order: 0,
    estimated_days: null,
    carrier: null,
    shipping_zone: { id: 4, name: 'Gulf' },
    created_at: null,
    updated_at: null,
  };
}
