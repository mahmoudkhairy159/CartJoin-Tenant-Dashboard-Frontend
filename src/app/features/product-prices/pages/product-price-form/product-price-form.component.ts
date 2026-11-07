import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ProductPriceType, ProductPriceTypeValues } from '@domain/enums/product-price-type';
import { ProductPrice, ProductPricePayload } from '@domain/models/pricing.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { MONEY_PATTERN } from '@shared/components/money-input/money-input.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { VariantPickerComponent } from '@shared/components/variant-picker/variant-picker.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { dateRangeValidator } from '@shared/forms/date-range.validator';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { fieldError, setControlApiError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { PRODUCT_PRICE_PERMISSIONS } from '../../product-prices.permissions';
import { ProductPricesApiService } from '../../services/product-prices-api.service';

/**
 * One price rule.
 *
 * **No active toggle**, because neither request accepts `is_active` and no
 * toggle route exists. Rendering a switch that silently did nothing would be
 * worse than leaving it out.
 *
 * `price` is held and sent as a **string**. The `decimal:0,2` rule wants two
 * places, and routing money through a JavaScript number to get there is exactly
 * the rounding this codebase avoids everywhere else.
 */
@Component({
  selector: 'app-product-price-form',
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
    DateFieldComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    VariantPickerComponent,
  ],
  templateUrl: './product-price-form.component.html',
})
export class ProductPriceFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ProductPricesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionsMap = PRODUCT_PRICE_PERMISSIONS;
  readonly priceTypes = ProductPriceTypeValues;

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  readonly priceId = signal<number | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly fieldError = fieldError;

  readonly isCreateMode = computed(() => this.priceId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'productPrices.form.createTitle' : 'productPrices.form.editTitle',
  );

  readonly typeLabels = translatedComputed<Readonly<Record<number, string>>>(() =>
    Object.fromEntries(
      ProductPriceTypeValues.map((value) => [
        value,
        this.i18n.instant(`productPrices.types.${value}`),
      ]),
    ),
  );

  readonly form = this.fb.group({
    variant_id: this.fb.control<number | null>(null, Validators.required),
    type: this.fb.control<ProductPriceType>(ProductPriceTypeValues[0]!, Validators.required),
    // A string, deliberately. Two decimal places, no thousands separator.
    price: ['', [Validators.required, Validators.pattern(MONEY_PATTERN)]],
    min_quantity: this.fb.control<number>(1, [
      Validators.required,
      Validators.min(1),
      Validators.pattern(/^\d+$/),
    ]),
    start_at: this.fb.control<string>(''),
    end_at: this.fb.control<string>(''),
  }, { validators: dateRangeValidator('start_at', 'end_at', { allowEqual: true }) });

  endDateError(): string | null {
    return this.form.hasError('dateRange') && this.form.controls.end_at.touched
      ? 'productPrices.form.errors.endBeforeStart'
      : fieldError(this.form.controls.end_at);
  }

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.priceId.set(id);
      if (id === null) {
        this.status.set('ready');
        return;
      }
      this.load(id);
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  reload(): void {
    const id = this.priceId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/product-prices']);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();

    const payload: ProductPricePayload = {
      variant_id: raw.variant_id as number,
      type: raw.type,
      price: raw.price,
      min_quantity: raw.min_quantity,
      start_at: raw.start_at || null,
      end_at: raw.end_at || null,
    };

    const id = this.priceId();
    const request =
      id === null
        ? this.api.createRecord(payload, formWriteOptions())
        : this.api.updateRecord(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(
          id === null ? 'productPrices.form.created' : 'productPrices.form.updated',
        );
        this.backToList();
      },
      error: (error: ApiError) => {
        const variantError = error.errors?.['variant_id']?.[0];
        if (error.statusCode === 404 && variantError) {
          this.submitState.finish();
          setControlApiError(this.form.controls.variant_id, variantError);
          focusFirstInvalidControl(this.form, this.host.nativeElement);
          return;
        }
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.submitState.finish();
          return;
        }
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
        focusFirstInvalidControl(this.form, this.host.nativeElement);
      },
    });
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .show(id)
      .pipe(
        tap((price) => {
          if (!price) {
            this.status.set('not-found');
            return;
          }
          this.patch(price);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return of(undefined);
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  readonly existingVariant = signal<{
    variant_id: number;
    variant_sku?: string | null;
    product_id?: number | null;
  } | null>(null);

  private patch(price: ProductPrice): void {
    this.existingVariant.set({
      variant_id: price.variant_id,
      variant_sku: price.variant?.sku,
      product_id: price.variant?.product_id,
    });
    this.form.patchValue({
      variant_id: price.variant_id,
      type: price.type ?? ProductPriceTypeValues[0]!,
      price: price.price,
      min_quantity: price.min_quantity,
      // The resource emits ISO 8601; a date input wants the date part only.
      start_at: datePart(price.start_at),
      end_at: datePart(price.end_at),
    });
    this.form.markAsPristine();
  }
}

/** `2026-09-11T00:00:00+00:00` → `2026-09-11`, which is what `<input type=date>` reads. */
function datePart(value: string | null): string {
  return value ? value.slice(0, 10) : '';
}
