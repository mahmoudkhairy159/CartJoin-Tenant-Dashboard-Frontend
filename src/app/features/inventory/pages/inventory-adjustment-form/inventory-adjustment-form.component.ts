import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatSelectModule } from '@angular/material/select';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { InventoryAdjustmentPayload } from '@domain/models/inventory.model';
import { ProductVariant } from '@domain/models/product-variant.model';
import { ProductsApiService } from '@features/products/services/products-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { INVENTORY_PERMISSIONS } from '../../inventory.permissions';
import { InventoryApiService } from '../../services/inventory-api.service';

/**
 * Post a stock correction.
 *
 * **Create only.** There is no update and no delete route for an adjustment, so
 * this component never loads one and has no edit mode.
 *
 * Two things the backend decides that shape this form:
 *
 * - **No location is sent.** The controller resolves the store's default
 *   location itself, so there is no picker and no field.
 * - **A variant is reached through its product.** No endpoint lists variants
 *   across products — `GET product/products/{id}/variants` is the only one — so
 *   picking a variant is a two-step cascade. The product picker sets which
 *   variants are offered; changing it clears the variant.
 *
 * `quantity_change` is signed and `not_in:0`: negative writes stock off,
 * positive adds it, and zero is rejected server-side. The field says so rather
 * than letting a zero round-trip for nothing.
 */
@Component({
  selector: 'app-inventory-adjustment-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    EntitySelectComponent,
  ],
  templateUrl: './inventory-adjustment-form.component.html',
  styleUrl: './inventory-adjustment-form.component.scss',
})
export class InventoryAdjustmentFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(InventoryApiService);
  private readonly products = inject(ProductsApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionsMap = INVENTORY_PERMISSIONS.adjustments;
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  /**
   * Variants for the currently picked product, keyed by the row's form group
   * rather than its index: removing a line shifts every index below it, and a
   * map keyed by position would hand the wrong variants to the wrong row.
   */
  readonly variantsByRow = signal<ReadonlyMap<ItemGroup, readonly ProductVariant[]>>(new Map());
  readonly loadingRows = signal<ReadonlySet<ItemGroup>>(new Set());

  readonly productSource = (query: { search?: string; per_page: number }) =>
    this.products.dropdown({ search: query.search, per_page: query.per_page }) as never;

  readonly form = this.fb.group({
    reason: ['', [Validators.required, Validators.maxLength(255)]],
    notes: this.fb.control<string>(''),
    items: this.fb.array<ItemGroup>([]),
  });

  constructor() {
    // One empty line, so the form is usable without a click to begin.
    this.addItem();
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  get items() {
    return this.form.controls.items;
  }

  itemGroup(): ItemGroup {
    return this.fb.group({
      product_id: this.fb.control<number | null>(null, Validators.required),
      variant_id: this.fb.control<number | null>(null, Validators.required),
      quantity_change: this.fb.control<number | null>(null, Validators.required),
    });
  }

  addItem(): void {
    const row = this.itemGroup();

    // Reactive controls do not emit `ngModelChange`, so the cascade is driven
    // from the control's own stream rather than a template binding.
    row.controls.product_id.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.onProductChange(row));

    this.items.push(row);
    this.form.markAsDirty();
  }

  removeItem(index: number): void {
    const row = this.items.at(index);
    this.items.removeAt(index);
    this.variantsByRow.update((current) => {
      const next = new Map(current);
      next.delete(row);
      return next;
    });
    this.form.markAsDirty();
  }

  variantsFor(row: ItemGroup): readonly ProductVariant[] {
    return this.variantsByRow().get(row) ?? [];
  }

  isLoadingVariants(row: ItemGroup): boolean {
    return this.loadingRows().has(row);
  }

  variantLabel(variant: ProductVariant): string {
    const name = variant.name ?? '';
    if (variant.sku) {
      return name ? `${variant.sku} — ${name}` : variant.sku;
    }
    return name || `#${variant.id}`;
  }

  /**
   * A different product means a different set of variants, so the chosen
   * variant is cleared rather than left pointing at something the new product
   * does not have.
   */
  onProductChange(row: ItemGroup): void {
    row.controls.variant_id.setValue(null, { emitEvent: false });

    const productId = row.controls.product_id.value;
    if (productId === null) {
      this.setVariants(row, []);
      return;
    }

    this.markLoading(row, true);
    this.products
      .variants(productId)
      .pipe(
        tap((variants) => {
          this.setVariants(row, variants ?? []);
          this.markLoading(row, false);
        }),
        catchError(() => {
          this.setVariants(row, []);
          this.markLoading(row, false);
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  readonly canSubmit = computed(() => !this.busy());

  backToList(): void {
    void this.router.navigate(['/inventory/adjustments']);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      return;
    }

    const raw = this.form.getRawValue();

    // `not_in:0` server-side. Catching it here saves a round trip and points at
    // the row rather than returning a whole-form 422.
    const zeroLine = raw.items.findIndex((item) => item.quantity_change === 0);
    if (zeroLine !== -1) {
      this.submitState.finish();
      this.toast.error('inventory.adjustments.form.errors.zeroQuantity');
      return;
    }

    const payload: InventoryAdjustmentPayload = {
      reason: raw.reason,
      notes: raw.notes || null,
      items: raw.items.map((item) => ({
        variant_id: item.variant_id as number,
        quantity_change: item.quantity_change as number,
      })),
    };

    this.api
      .createAdjustment(payload, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.form.markAsPristine();
          this.toast.success('inventory.adjustments.form.created');
          this.backToList();
        },
        error: (error: ApiError) => {
          // A variant the store does not own answers 404, not 422 — the backend
          // does that on purpose so a foreign id looks like a missing one. It is
          // a problem with what was picked, so it belongs on the form.
          if (error.statusCode === 404) {
            this.submitState.finish();
            this.toast.error('inventory.adjustments.form.errors.unknownVariant');
            return;
          }
          this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
        },
      });
  }

  private setVariants(row: ItemGroup, variants: readonly ProductVariant[]): void {
    this.variantsByRow.update((current) => new Map(current).set(row, variants));
  }

  private markLoading(row: ItemGroup, loading: boolean): void {
    this.loadingRows.update((current) => {
      const next = new Set(current);
      if (loading) {
        next.add(row);
      } else {
        next.delete(row);
      }
      return next;
    });
  }
}

/** One line of the adjustment: a product, one of its variants, and a delta. */
type ItemGroup = FormGroup<{
  product_id: FormControl<number | null>;
  variant_id: FormControl<number | null>;
  quantity_change: FormControl<number | null>;
}>;
