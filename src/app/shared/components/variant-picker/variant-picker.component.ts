import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  forwardRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ControlValueAccessor,
  FormControl,
  NG_VALUE_ACCESSOR,
  ReactiveFormsModule,
} from '@angular/forms';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { ProductVariant } from '@domain/models/product-variant.model';
import { ProductsApiService } from '@features/products/services/products-api.service';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';

let nextVariantPickerId = 0;

/**
 * Picks one product variant, in the two steps the API forces.
 *
 * **No endpoint lists variants across products.**
 * `GET product/products/{id}/variants` is the only one, so a variant cannot be
 * searched for directly: the product has to be chosen first, and that choice is
 * what fetches the options. Changing the product clears the variant rather than
 * leaving it pointing at something the new product does not have.
 *
 * The control's value is the **variant id** alone. The product is a means of
 * getting there and is not part of the value, because no payload on this
 * surface wants it — inventory adjustments, product prices and price-list items
 * all take `variant_id` and nothing else.
 *
 * When a value is written in from outside (editing an existing row), the
 * product is unknown and the variant list stays empty until the operator picks
 * a product. The current id is still held and still submitted, so opening an
 * edit form and saving without touching this control does not silently drop it.
 */
@Component({
  selector: 'app-variant-picker',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BidiTranslateComponent, ReactiveFormsModule, TranslatePipe, MatSelectModule, EntitySelectComponent, EntityLinkComponent],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => VariantPickerComponent),
      multi: true,
    },
  ],
  templateUrl: './variant-picker.component.html',
})
export class VariantPickerComponent implements ControlValueAccessor {
  private readonly products = inject(ProductsApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly productLabel = input<string>('');
  readonly variantLabel = input<string>('');
  readonly error = input<string | null>(null);
  readonly testId = input<string>('variant-picker');
  readonly labelId = `variant-picker-label-${nextVariantPickerId++}`;
  readonly errorId = `${this.labelId}-error`;
  readonly existingVariant = input<{
    variant_id: number;
    variant_name?: string | null;
    variant_sku?: string | null;
    product_id?: number | null;
  } | null>(null);

  readonly productControl = new FormControl<number | null>(null);
  readonly variantControl = new FormControl<number | null>(null);

  readonly variants = signal<readonly ProductVariant[]>([]);
  readonly loading = signal(false);
  /** True once a value arrived from the form but no product has been picked. */
  readonly unresolved = signal(false);

  private onChange: (value: number | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  constructor() {
    this.productControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((productId) => this.loadVariants(productId));

    this.variantControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((variantId) => {
        this.unresolved.set(false);
        this.onChange(variantId);
      });
  }

  writeValue(value: number | null): void {
    this.variantControl.setValue(value, { emitEvent: false });
    // A written-in id has no product attached, so the select has nothing to
    // show. The template says so rather than rendering a blank field.
    this.unresolved.set(value !== null && this.variants().length === 0);
  }

  registerOnChange(fn: (value: number | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    const options = { emitEvent: false };
    if (disabled) {
      this.productControl.disable(options);
      this.variantControl.disable(options);
    } else {
      this.productControl.enable(options);
      this.variantControl.enable(options);
    }
  }

  markTouched(): void {
    this.onTouched();
  }

  readonly productSource = (query: { search?: string; per_page: number }) =>
    this.products.dropdown({ search: query.search, per_page: query.per_page }) as never;

  label(variant: ProductVariant): string {
    const name = variant.name ?? '';
    if (variant.sku) {
      return name ? `${variant.sku} — ${name}` : variant.sku;
    }
    return name || `#${variant.id}`;
  }

  private loadVariants(productId: number | null): void {
    this.variantControl.setValue(null, { emitEvent: false });
    this.onChange(null);
    this.unresolved.set(false);

    if (productId === null) {
      this.variants.set([]);
      return;
    }

    this.loading.set(true);
    this.products
      .variants(productId)
      .pipe(
        tap((variants) => {
          this.variants.set(variants ?? []);
          this.loading.set(false);
        }),
        catchError(() => {
          this.variants.set([]);
          this.loading.set(false);
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}
