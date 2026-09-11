import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ToastService } from '@core/notifications/toast.service';
import { InventoryAdjustmentFormComponent } from './inventory-adjustment-form.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('InventoryAdjustmentFormComponent', () => {
  let fixture: ComponentFixture<InventoryAdjustmentFormComponent>;
  let http: HttpTestingController;
  let errors: string[];

  function setUp(): void {
    errors = [];

    TestBed.configureTestingModule({
      imports: [InventoryAdjustmentFormComponent],
      providers: [
        provideRouter([{ path: 'inventory/adjustments', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        {
          provide: ToastService,
          useValue: {
            error: (key: string) => errors.push(key),
            success: () => undefined,
            info: () => undefined,
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
  }

  function render(): void {
    fixture = TestBed.createComponent(InventoryAdjustmentFormComponent);
    fixture.detectChanges();
  }

  function fillLine(index: number, productId: number, variantId: number, change: number): void {
    const row = fixture.componentInstance.items.at(index);
    row.controls.product_id.setValue(productId);
    row.controls.variant_id.setValue(variantId);
    row.controls.quantity_change.setValue(change);
  }

  function fillReason(reason = 'Stocktake'): void {
    fixture.componentInstance.form.controls.reason.setValue(reason);
  }

  it('opens with one empty line, so the form is usable without a click', () => {
    setUp();
    render();

    expect(fixture.componentInstance.items.length).toBe(1);
  });

  /**
   * No endpoint lists variants across products, so picking a product is what
   * fetches the variants that can be chosen.
   */
  it('loads the variants of the picked product', () => {
    setUp();
    render();

    fixture.componentInstance.items.at(0).controls.product_id.setValue(7);

    http
      .expectOne((r) => r.url === apiUrl('/product/products/7/variants') && r.method === 'GET')
      .flush(envelope([variant()]));

    expect(
      fixture.componentInstance.variantsFor(fixture.componentInstance.items.at(0)),
    ).toHaveLength(1);
  });

  /** A new product has different variants, so the old choice cannot stand. */
  it('clears the chosen variant when the product changes', () => {
    setUp();
    render();

    const row = fixture.componentInstance.items.at(0);
    row.controls.product_id.setValue(7);
    http
      .expectOne((r) => r.url === apiUrl('/product/products/7/variants'))
      .flush(envelope([variant()]));
    row.controls.variant_id.setValue(11);

    row.controls.product_id.setValue(8);
    http.expectOne((r) => r.url === apiUrl('/product/products/8/variants')).flush(envelope([]));

    expect(row.controls.variant_id.value).toBeNull();
  });

  /**
   * Removing a line must not hand its variants to the row that takes its place.
   * That is the whole reason the map is keyed by form group, not by index.
   */
  it('keeps each row its own variants after one is removed', () => {
    setUp();
    render();

    fixture.componentInstance.addItem();
    const [first, second] = [
      fixture.componentInstance.items.at(0),
      fixture.componentInstance.items.at(1),
    ];

    first.controls.product_id.setValue(7);
    http
      .expectOne((r) => r.url === apiUrl('/product/products/7/variants'))
      .flush(envelope([variant()]));

    second.controls.product_id.setValue(8);
    http
      .expectOne((r) => r.url === apiUrl('/product/products/8/variants'))
      .flush(envelope([{ ...variant(), id: 22, sku: 'SKU-B' }]));

    fixture.componentInstance.removeItem(0);

    const remaining = fixture.componentInstance.items.at(0);
    expect(remaining).toBe(second);
    expect(fixture.componentInstance.variantsFor(remaining)[0]?.id).toBe(22);
  });

  /** `not_in:0` server-side. Caught here so the operator is not told by a 422. */
  it('refuses a zero change without calling the API', () => {
    setUp();
    render();

    fillReason();
    fillLine(0, 7, 11, 0);
    fixture.componentInstance.submit();

    http.expectNone((r) => r.method === 'POST');
    expect(errors).toContain('inventory.adjustments.form.errors.zeroQuantity');
  });

  it('posts reason, notes and lines, and never a location or a tenant', () => {
    setUp();
    render();

    fillReason();
    fillLine(0, 7, 11, -3);
    fixture.componentInstance.submit();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/inventory/adjustments') && r.method === 'POST',
    );
    const body = request.request.body as Record<string, unknown>;

    expect(body['reason']).toBe('Stocktake');
    expect(body['items']).toEqual([{ variant_id: 11, quantity_change: -3 }]);
    expect(Object.keys(body)).not.toContain('location_id');
    expect(Object.keys(body)).not.toContain('tenant_id');
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);

    request.flush(envelope({ id: 9 }), { status: 201, statusText: 'Created' });
  });

  /**
   * A variant the store does not own answers 404, not 422 — deliberate, so a
   * foreign id is indistinguishable from a missing one. It is still a problem
   * with what was picked, so it belongs on the form rather than on a dead page.
   */
  it('treats a 404 as a bad pick rather than a missing page', () => {
    setUp();
    render();

    fillReason();
    fillLine(0, 7, 999, 5);
    fixture.componentInstance.submit();

    http
      .expectOne((r) => r.url === apiUrl('/inventory/adjustments') && r.method === 'POST')
      .flush({ message: 'Not found' }, { status: 404, statusText: 'Not Found' });

    expect(errors).toContain('inventory.adjustments.form.errors.unknownVariant');
    expect(fixture.componentInstance.busy()).toBe(false);
  });

  it('does not submit a line without a variant', () => {
    setUp();
    render();

    fillReason();
    fixture.componentInstance.items.at(0).controls.quantity_change.setValue(4);
    fixture.componentInstance.submit();

    http.expectNone((r) => r.method === 'POST');
  });

  afterEach(() => {
    // Requests the component abandoned (a superseded cascade fetch, anything
    // still open when the fixture tears down) are already cancelled, and
    // flushing one throws — which would then leave the TestBed instantiated
    // and break the *next* test rather than this one.
    http
      .match(() => true)
      .forEach((request) => {
        if (!request.cancelled) {
          request.flush(envelope(null));
        }
      });
    http.verify();
  });
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function variant() {
  return {
    id: 11,
    product_id: 7,
    tenant_id: 1,
    sku: 'SKU-A',
    name: 'Red / Small',
    description: null,
    price: 10,
    compare_at_price: null,
    cost_price: null,
    weight: null,
    image_id: null,
    is_active: true,
    sort_order: 1,
    created_at: null,
    updated_at: null,
  };
}
