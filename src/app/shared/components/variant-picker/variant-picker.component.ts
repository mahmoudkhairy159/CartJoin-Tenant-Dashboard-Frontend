import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  untracked,
  computed,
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
import { MatButtonModule } from '@angular/material/button';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription, catchError, finalize, of } from 'rxjs';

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
  imports: [
    MatButtonModule,
    BidiTranslateComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatSelectModule,
    EntitySelectComponent,
    EntityLinkComponent,
  ],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => VariantPickerComponent),
      multi: true,
    },
  ],
  templateUrl: './variant-picker.component.html',
  styles: `
    .variant-picker--compact {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--appSpace6);
      align-items: center;
    }
    .variant-picker--compact .tagus-form-group {
      margin: 0;
    }
    .variant-picker__product {
      display: flex;
      align-items: center;
      gap: var(--appSpace1);
      min-inline-size: 0;
    }
    .variant-picker__product app-entity-link {
      flex: 1;
    }
    .variant-picker--compact mat-select {
      font-family: var(--appFontMono);
    }
  `,
})
export class VariantPickerComponent implements ControlValueAccessor {
  private readonly products = inject(ProductsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private variantRequest?: Subscription;

  readonly compact = input(false);
  readonly choosingProduct = signal(false);
  readonly selectedProduct = signal<DropdownOption | null>(null);
  readonly productName = computed(
    () => this.selectedProduct()?.name ?? this.existingVariant()?.product_name ?? null,
  );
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
    product_name?: string | null;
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
    effect(() => {
      const original = this.existingVariant();
      untracked(() => {
        if (!original?.product_id || this.productControl.value === original.product_id) return;
        this.productControl.setValue(original.product_id, { emitEvent: false });
        if (original.product_name)
          this.selectedProduct.set({ id: original.product_id, name: original.product_name });
        this.loadVariants(original.product_id, true);
      });
    });
    this.productControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((productId) => {
        // Restoring the label on edit also emits selectedOptionChange. Only a
        // new form value should return the compact picker to its product link.
        this.choosingProduct.set(productId === null);
        this.loadVariants(productId);
      });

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

  readonly productSource = this.products.pickerSource;

  readonly selectedVariantLabel = (): string => {
    const variant = this.variants().find((item) => item.id === this.variantControl.value);
    return variant
      ? this.label(variant)
      : this.existingVariant()?.variant_sku || this.existingVariant()?.variant_name || '';
  };

  label(variant: ProductVariant): string {
    if (this.compact()) return variant.sku || `#${variant.id}`;
    const name = variant.name ?? '';
    if (variant.sku) {
      return name ? `${variant.sku} — ${name}` : variant.sku;
    }
    return name || `#${variant.id}`;
  }

  private loadVariants(productId: number | null, preserve = false): void {
    this.variantRequest?.unsubscribe();
    this.variants.set([]);
    if (!preserve) {
      this.variantControl.setValue(null, { emitEvent: false });
      this.onChange(null);
      this.unresolved.set(false);
      this.selectedProduct.set(null);
    }

    if (productId === null) return;

    this.loading.set(true);
    this.variantRequest = this.products
      .variants(productId)
      .pipe(
        catchError(() => of(undefined)),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((variants) => {
        this.variants.set(variants ?? []);
        this.unresolved.set(
          this.variantControl.value != null &&
            !variants?.some((variant) => variant.id === this.variantControl.value),
        );
      });
  }
}
