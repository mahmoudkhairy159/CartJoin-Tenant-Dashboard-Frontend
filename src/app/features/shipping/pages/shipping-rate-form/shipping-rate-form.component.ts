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
import { MatCheckboxModule } from '@angular/material/checkbox';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, catchError, of, tap } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ShippingRate, ShippingRatePayload } from '@domain/models/shipping.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { ShippingApiService } from '../../services/shipping-api.service';
import { SHIPPING_RATE_PERMISSIONS } from '../../shipping.permissions';

/** `DECIMAL(10,2)` — up to two places, and never parsed into a float. */
const DECIMAL_PATTERN = /^\d+(\.\d{1,2})?$/;
/** Weights allow more precision than money, so they get their own rule. */
const WEIGHT_PATTERN = /^\d+(\.\d{1,3})?$/;

/**
 * Create or edit a shipping rate.
 *
 * Two things the backend expects that are easy to get wrong:
 *
 * - **The method is fixed at creation.** A rate is posted to
 *   `shipping/methods/{method}/rates` and updated at `shipping/rates/{id}`;
 *   nothing reparents it, so the picker is create-only and
 *   `shipping_method_id` never appears in a payload.
 * - **An empty bound means "no limit", not zero.** All four bounds are
 *   `nullable`, so a blank field is submitted as `null` rather than `'0'` —
 *   which would be a rate that applies to nothing.
 *
 * Every amount is a decimal string end to end; no field is a number input.
 */
@Component({
  selector: 'app-shipping-rate-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    ActionButtonComponent,
    AlertComponent,
    EntityLinkComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './shipping-rate-form.component.html',
  styleUrl: './shipping-rate-form.component.scss',
})
export class ShippingRateFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ShippingApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionsMap = SHIPPING_RATE_PERMISSIONS;

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  readonly rateId = signal<number | null>(null);
  readonly lockedMethodName = signal<string | null>(null);
  /** The same method as a destination, so the locked name stays navigable. */
  readonly lockedMethodId = signal<number | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly isCreateMode = computed(() => this.rateId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'shippingRates.form.createTitle' : 'shippingRates.form.editTitle',
  );

  readonly methodSource: EntitySelectSource = (query) =>
    this.api.methodOptions({ search: query.search });

  readonly form = this.fb.group({
    shipping_method_id: this.fb.control<number | null>(null, Validators.required),
    rate: ['', [Validators.required, Validators.pattern(DECIMAL_PATTERN)]],
    is_free: this.fb.control(false),
    priority: this.fb.control<number | null>(0, [Validators.required, Validators.min(0), Validators.max(65535), Validators.pattern(/^\d+$/)]),
    min_order_amount: this.fb.control<string>('', Validators.pattern(DECIMAL_PATTERN)),
    max_order_amount: this.fb.control<string>('', Validators.pattern(DECIMAL_PATTERN)),
    min_weight: this.fb.control<string>('', Validators.pattern(WEIGHT_PATTERN)),
    max_weight: this.fb.control<string>('', Validators.pattern(WEIGHT_PATTERN)),
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.rateId.set(id);
      if (id === null) {
        this.applyMethodFromQuery();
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
    const id = this.rateId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/shipping-rates']);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    const id = this.rateId();

    const payload: ShippingRatePayload = {
      rate: raw.rate,
      is_free: raw.is_free,
      priority: raw.priority ?? 0,
      min_order_amount: blankToNull(raw.min_order_amount),
      max_order_amount: blankToNull(raw.max_order_amount),
      min_weight: blankToNull(raw.min_weight),
      max_weight: blankToNull(raw.max_weight),
    };

    const request: Observable<unknown> =
      id === null
        ? this.api.createRate(raw.shipping_method_id as number, payload, formWriteOptions())
        : this.api.updateRate(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(
          id === null ? 'shippingRates.form.created' : 'shippingRates.form.updated',
        );
        this.backToList();
      },
      error: (error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.submitState.finish();
          return;
        }
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
      },
    });
  }

  /** `?shippingMethodId=` from a method's Rates tab. */
  private applyMethodFromQuery(): void {
    const raw = this.route.snapshot.queryParamMap.get('shippingMethodId');
    const methodId = raw === null ? null : Number(raw);
    if (methodId !== null && Number.isSafeInteger(methodId) && methodId > 0) {
      this.form.controls.shipping_method_id.setValue(methodId);
    }
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .showRate(id)
      .pipe(
        tap((rate) => {
          if (!rate) {
            this.status.set('not-found');
            return;
          }
          this.patch(rate);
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

  private patch(rate: ShippingRate): void {
    this.form.patchValue({
      shipping_method_id: rate.shipping_method_id,
      rate: rate.rate,
      is_free: rate.is_free,
      priority: rate.priority ?? 0,
      min_order_amount: rate.min_order_amount ?? '',
      max_order_amount: rate.max_order_amount ?? '',
      min_weight: rate.min_weight ?? '',
      max_weight: rate.max_weight ?? '',
    });
    this.form.controls.shipping_method_id.disable({ emitEvent: false });
    this.lockedMethodName.set(rate.shipping_method?.name ?? `#${rate.shipping_method_id}`);
    this.lockedMethodId.set(rate.shipping_method_id ?? null);
    this.form.markAsPristine();
  }
}

/** A blank bound is "no limit on that side" — `null`, never `'0'`. */
function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
