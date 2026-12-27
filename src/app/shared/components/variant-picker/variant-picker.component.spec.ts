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
  template:
    '<app-variant-picker [formControl]="control" [existingVariant]="original()" [compact]="compact()" />',
})
class HostComponent {
  readonly compact = signal(false);
  readonly original = signal<{
    variant_id: number;
    product_id: number | null;
    variant_sku?: string;
    variant_name?: null;
  } | null>(null);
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
  it('renders a compact product link from its ID when the price item has no product name', async () => {
    setUp();
    fixture.componentInstance.compact.set(true);
    fixture.componentInstance.original.set({
      product_id: 22,
      variant_id: 77,
      variant_sku: 'CHAIR-22',
      variant_name: null,
    });
    fixture.componentInstance.control.setValue(77);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    http
      .match((request) => request.url.endsWith('/list-dropdown'))
      .forEach((request) =>
        request.flush(
          envelope({
            data: [{ id: 1, name: 'First-page product' }],
            pagination: { total: 30, per_page: 10, current_page: 1, last_page: 3, from: 1, to: 10 },
          }),
        ),
      );
    http.expectOne(apiUrl('/product/products/22')).flush(envelope({ id: 22, name: 'Oak chair' }));
    http
      .expectOne(apiUrl('/product/products/22/variants?page=1&per_page=100'))
      .flush(variantPage([{ ...variant(), id: 77, product_id: 22, sku: 'CHAIR-22' }]));
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector(
      '.variant-picker__product a',
    ) as HTMLAnchorElement;
    expect(link?.textContent).toContain('Oak chair');
    expect(link?.getAttribute('href')).toBe('/products/22');
    expect(fixture.nativeElement.querySelector('mat-select')?.textContent).toContain('CHAIR-22');
    expect(fixture.componentInstance.control.value).toBe(77);
    expect(fixture.componentInstance.control.pristine).toBe(true);
    expect(picker().productControl.value).toBe(22);
  });

  it('keeps compact editing open when the picker restores its current label', () => {
    setUp();
    fixture.componentInstance.compact.set(true);
    fixture.detectChanges();
    picker().productControl.setValue(7);
    picker().selectedProduct.set({ id: 7, name: 'Oak chair' });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLButtonElement>('.variant-picker__product button')!.click();
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();

    expect(root.querySelector<HTMLInputElement>('app-entity-select input')?.value).toBe('Oak chair');
    expect(picker().productControl.value).toBe(7);
  });

  it('loads variants only after a product is picked', () => {
    setUp();

    expect(picker().variants()).toHaveLength(0);
    http.expectNone((r) => r.url.includes('/variants'));

    picker().productControl.setValue(7);
    http
      .expectOne((r) => r.url === apiUrl('/product/products/7/variants'))
      .flush(variantPage([variant()]));

    expect(picker().variants()).toHaveLength(1);
  });

  it('writes the variant id, not the product, into the outer control', () => {
    setUp();

    picker().productControl.setValue(7);
    http
      .expectOne((r) => r.url === apiUrl('/product/products/7/variants'))
      .flush(variantPage([variant()]));

    picker().variantControl.setValue(11);

    expect(fixture.componentInstance.control.value).toBe(11);
  });

  it('clears the value when the product changes', () => {
    setUp();

    picker().productControl.setValue(7);
    http
      .expectOne((r) => r.url === apiUrl('/product/products/7/variants'))
      .flush(variantPage([variant()]));
    picker().variantControl.setValue(11);
    expect(fixture.componentInstance.control.value).toBe(11);

    picker().productControl.setValue(8);
    http.expectOne((r) => r.url === apiUrl('/product/products/8/variants')).flush(variantPage([]));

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

  it('loads the supplied product variants without changing the stored variant', () => {
    setUp();
    fixture.componentInstance.original.set({ variant_id: 21, product_id: 7 });
    fixture.componentInstance.control.setValue(21);
    fixture.detectChanges();
    expect(picker().productControl.value).toBe(7);
    http
      .expectOne((r) => r.url === apiUrl('/product/products/7/variants'))
      .flush(variantPage([{ ...variant(), id: 21 }]));
    fixture.detectChanges();
    expect(picker().variantControl.value).toBe(21);
    expect(fixture.componentInstance.control.value).toBe(21);
    expect(fixture.componentInstance.control.dirty).toBe(false);
    expect(picker().variants()[0]?.sku).toBe('SKU-A');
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

  it('cancels stale variant reads when changing or clearing the product', () => {
    setUp();
    picker().productControl.setValue(7);
    const first = http.expectOne((r) => r.url === apiUrl('/product/products/7/variants'));
    picker().productControl.setValue(8);
    const second = http.expectOne((r) => r.url === apiUrl('/product/products/8/variants'));
    expect(first.cancelled).toBe(true);
    expect(picker().loading()).toBe(true);

    picker().productControl.setValue(null);
    expect(second.cancelled).toBe(true);
    expect(picker().loading()).toBe(false);
    expect(picker().variants()).toEqual([]);
  });

  it('removes old variants immediately while a different product loads', () => {
    setUp();
    picker().productControl.setValue(7);
    http
      .expectOne((r) => r.url === apiUrl('/product/products/7/variants'))
      .flush(variantPage([variant()]));

    picker().productControl.setValue(8);
    expect(picker().variants()).toEqual([]);
    expect(picker().loading()).toBe(true);
  });

  it('empties the options when the product is cleared', () => {
    setUp();

    picker().productControl.setValue(7);
    http
      .expectOne((r) => r.url === apiUrl('/product/products/7/variants'))
      .flush(variantPage([variant()]));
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

function variantPage(items: ReturnType<typeof variant>[]) {
  return envelope({
    items,
    pagination: {
      current_page: 1, last_page: 1, per_page: 100, total: items.length,
      from: items.length ? 1 : null, to: items.length || null,
    },
  });
}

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
