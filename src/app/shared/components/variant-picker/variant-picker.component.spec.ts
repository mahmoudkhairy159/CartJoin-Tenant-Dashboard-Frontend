import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { VariantPickerComponent } from './variant-picker.component';
import { apiUrl } from '../../../../testing/api-url';
import { signInAsOwner } from '../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../testing/translate.stub';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, VariantPickerComponent],
  template: '<app-variant-picker [formControl]="control" [existingVariant]="original()" />',
})
class HostComponent {
  readonly original = signal<{ variant_id: number; product_id: number | null } | null>(null);
  readonly control = new FormControl<number | null>(null);
}

describe('VariantPickerComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTranslateStub(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
  }

  function picker(): VariantPickerComponent {
    return fixture.debugElement.children[0]!.componentInstance as VariantPickerComponent;
  }

  afterEach(() => {
    http
      .match(() => true)
      .forEach((request) => {
        if (!request.cancelled) {
          request.flush(envelope(null));
        }
      });
    http.verify();
  });

  /** The whole reason this control exists: variants are reached through a product. */
  it('loads variants only after a product is picked', () => {
    setUp();

    expect(picker().variants()).toHaveLength(0);
    http.expectNone((r) => r.url.includes('/variants'));

    picker().productControl.setValue(7);
    http
      .expectOne((r) => r.url === apiUrl('/product/products/7/variants'))
      .flush(envelope([variant()]));

    expect(picker().variants()).toHaveLength(1);
  });

  it('writes the variant id, not the product, into the outer control', () => {
    setUp();

    picker().productControl.setValue(7);
    http
      .expectOne((r) => r.url === apiUrl('/product/products/7/variants'))
      .flush(envelope([variant()]));

    picker().variantControl.setValue(11);

    expect(fixture.componentInstance.control.value).toBe(11);
  });

  it('clears the value when the product changes', () => {
    setUp();

    picker().productControl.setValue(7);
    http
      .expectOne((r) => r.url === apiUrl('/product/products/7/variants'))
      .flush(envelope([variant()]));
    picker().variantControl.setValue(11);
    expect(fixture.componentInstance.control.value).toBe(11);

    picker().productControl.setValue(8);
    http.expectOne((r) => r.url === apiUrl('/product/products/8/variants')).flush(envelope([]));

    expect(fixture.componentInstance.control.value).toBeNull();
  });

  /**
   * Editing an existing row writes in a variant id whose product is unknown —
   * no endpoint maps a variant back to its product. The value must survive
   * anyway, or opening an edit form and saving would silently drop it.
   */
  it('keeps a written-in value that has no product behind it', () => {
    setUp();

    fixture.componentInstance.control.setValue(42);
    fixture.detectChanges();

    expect(picker().variantControl.value).toBe(42);
    expect(picker().unresolved()).toBe(true);
    expect(fixture.componentInstance.control.value).toBe(42);
  });

  it('links an existing variant to its supplied product even without a name', () => {
    setUp();
    fixture.componentInstance.original.set({ variant_id: 21, product_id: 7 });
    fixture.componentInstance.control.setValue(21);
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector(
      '.variant-picker__reference a',
    ) as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/products/7');
    expect(link.textContent).toContain('#21');
    http.expectNone((r) => r.url.includes('/variants'));
  });

  it('keeps an existing variant as text when its product id is missing', () => {
    setUp();
    fixture.componentInstance.original.set({ variant_id: 21, product_id: null });
    fixture.componentInstance.control.setValue(21);
    fixture.detectChanges();
    const reference = fixture.nativeElement.querySelector(
      '.variant-picker__reference',
    ) as HTMLElement;
    expect(reference.textContent).toContain('#21');
    expect(reference.querySelector('a')).toBeNull();
  });

  it('empties the options when the product is cleared', () => {
    setUp();

    picker().productControl.setValue(7);
    http
      .expectOne((r) => r.url === apiUrl('/product/products/7/variants'))
      .flush(envelope([variant()]));
    expect(picker().variants()).toHaveLength(1);

    picker().productControl.setValue(null);

    expect(picker().variants()).toHaveLength(0);
    http.expectNone((r) => r.url.includes('/variants'));
  });

  it('labels a variant by SKU and name, falling back to the id', () => {
    setUp();

    expect(picker().label(variant())).toBe('SKU-A — Red / Small');
    expect(picker().label({ ...variant(), name: null })).toBe('SKU-A');
    expect(picker().label({ ...variant(), sku: null, name: null })).toBe('#11');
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
