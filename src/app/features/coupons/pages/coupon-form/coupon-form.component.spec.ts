import { TenantFeatureAccessStore } from '@core/authorization/tenant-feature-access.store';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { CouponType } from '@domain/enums/coupon-type';
import { CouponFormComponent } from './coupon-form.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('CouponFormComponent', () => {
  let fixture: ComponentFixture<CouponFormComponent>;
  let http: HttpTestingController;

  function setUp(params: Record<string, string> = {}): void {
    TestBed.configureTestingModule({
      imports: [CouponFormComponent],
      providers: [
        { provide: TenantFeatureAccessStore, useValue: { reason: () => null, refresh: vi.fn() } },
        provideRouter([{ path: 'coupons', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap(params)) },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
  }

  function render(): void {
    fixture = TestBed.createComponent(CouponFormComponent);
    fixture.detectChanges();
  }

  function flushCoupon(overrides: Record<string, unknown> = {}): void {
    http
      .expectOne((r) => r.url === apiUrl('/coupons/5') && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: { ...coupon(), ...overrides } });
    fixture.detectChanges();
  }

  function fillRequired(): void {
    fixture.componentInstance.form.patchValue({
      code: 'SPRING',
      type: CouponType.PERCENTAGE,
      value: '10.00',
      en: { name: 'Spring', description: '' },
      ar: { name: 'ربيع', description: '' },
    });
  }

  it('sends locale groups, string amounts and no tenant on create', () => {
    setUp();
    render();

    fillRequired();
    fixture.componentInstance.form.patchValue({ min_order_amount: '50.00' });
    fixture.componentInstance.submit();

    const body = http.expectOne((r) => r.url === apiUrl('/coupons') && r.method === 'POST').request
      .body as Record<string, unknown>;

    expect(body['en']).toEqual({ name: 'Spring', description: null });
    expect(body['ar']).toEqual({ name: 'ربيع', description: null });
    expect(body['value']).toBe('10.00');
    expect(body['min_order_amount']).toBe('50.00');
    expect(body['is_active']).toBe(1);
    expect(Object.keys(body)).not.toContain('tenant_id');
  });

  /** Create is always authoritative about restrictions, even when both are empty. */
  it('sends both restriction arrays on create', () => {
    setUp();
    render();

    fillRequired();
    fixture.componentInstance.submit();

    const body = http.expectOne((r) => r.url === apiUrl('/coupons') && r.method === 'POST').request
      .body as Record<string, unknown>;

    expect(body['product_ids']).toEqual([]);
    expect(body['category_ids']).toEqual([]);
  });

  /**
   * The reason this spec exists. Sending `product_ids` replaces the stored set,
   * so an edit that never touched a picker must omit both keys — otherwise
   * renaming a coupon would quietly drop its restrictions.
   */
  it('omits both restriction arrays when neither picker was touched', () => {
    setUp({ id: '5' });
    render();
    flushCoupon({ product_ids: [1, 2], category_ids: [7] });

    fixture.componentInstance.form.patchValue({ code: 'SPRING25' });
    fixture.componentInstance.submit();

    const body = http.expectOne((r) => r.url === apiUrl('/coupons/5') && r.method === 'PUT').request
      .body as Record<string, unknown>;

    expect(body['code']).toBe('SPRING25');
    expect(Object.keys(body)).not.toContain('product_ids');
    expect(Object.keys(body)).not.toContain('category_ids');
  });

  it('sends the whole remaining list once a restriction is removed', () => {
    setUp({ id: '5' });
    render();
    flushCoupon({ product_ids: [1, 2], category_ids: [] });

    fixture.componentInstance.removeProduct(0);
    fixture.componentInstance.submit();

    const body = http.expectOne((r) => r.url === apiUrl('/coupons/5') && r.method === 'PUT').request
      .body as Record<string, unknown>;

    expect(body['product_ids']).toEqual([2]);
    expect(body['category_ids']).toEqual([]);
  });

  it('ignores a product that is already restricted', () => {
    setUp();
    render();

    fixture.componentInstance.addProduct({ id: 3, name: 'Mug' });
    fixture.componentInstance.addProduct({ id: 3, name: 'Mug' });

    expect(fixture.componentInstance.products().length).toBe(1);
  });

  /** `ends_at` is `after:starts_at` server-side — strictly after. */
  it('refuses to submit when the end is not after the start', () => {
    setUp();
    render();

    fillRequired();
    fixture.componentInstance.form.patchValue({
      starts_at: '2026-01-02T10:00',
      ends_at: '2026-01-01T10:00',
    });
    fixture.componentInstance.submit();

    http.expectNone((r) => r.url === apiUrl('/coupons') && r.method === 'POST');
    expect(fixture.componentInstance.form.hasError('dateRange')).toBe(true);
  });

  /** Blank optional fields are `null`, which is what "unset" means server-side. */
  it('sends untouched optional amounts and dates as null', () => {
    setUp();
    render();

    fillRequired();
    fixture.componentInstance.submit();

    const body = http.expectOne((r) => r.url === apiUrl('/coupons') && r.method === 'POST').request
      .body as Record<string, unknown>;

    expect(body['min_order_amount']).toBeNull();
    expect(body['max_discount_amount']).toBeNull();
    expect(body['starts_at']).toBeNull();
    expect(body['ends_at']).toBeNull();
  });

  it('uses the product name for a restored restriction', () => {
    setUp({ id: '5' });
    render();
    flushCoupon({
      product_ids: [42],
      category_ids: [],
      restricted_products: [{ id: 42, name: 'Spring tote' }],
    });

    expect(fixture.componentInstance.products()[0]).toEqual({ id: 42, label: 'Spring tote' });
  });

  // No `http.verify()`: both restriction pickers fetch their dropdown feeds as
  // soon as they render, and that is not what any of these tests is about.
});

function coupon() {
  return {
    id: 5,
    tenant_id: 1,
    code: 'SPRING',
    type: CouponType.PERCENTAGE,
    type_label: 'Percentage',
    value: '10.00',
    min_order_amount: null,
    max_discount_amount: null,
    is_stackable: false,
    first_order_only: false,
    is_active: 1,
    usage_limit_global: null,
    usage_limit_per_user: null,
    used_count: 0,
    starts_at: null,
    ends_at: null,
    name: 'Spring',
    description: null,
    created_at: null,
    updated_at: null,
    translations: {
      en: { name: 'Spring', description: null },
      ar: { name: 'ربيع', description: null },
    },
  };
}
