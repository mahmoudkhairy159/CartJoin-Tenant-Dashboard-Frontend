import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { SHIPMENT_PERMISSIONS } from '@features/shipping/shipping.permissions';
import { ShippingApiService } from '@features/shipping/services/shipping-api.service';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { DateTimeFieldComponent } from '@shared/components/date-time-field/date-time-field.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { CurrencyLookupService } from '../../../currencies/services/currency-lookup.service';
import { ShippingProvidersApiService } from '../../services/shipping-providers-api.service';
import { SHIPPING_RATE_QUOTE_PERMISSIONS } from '../../shipping-providers.permissions';

/** `DECIMAL` — two places, carried as a string so no float touches money. */
const DECIMAL_PATTERN = /^\d+(\.\d{1,2})?$/;

/**
 * Record a price a carrier quoted.
 *
 * **Create-only.** There is no update route on this resource, so a quote that
 * was entered wrongly is deleted and re-entered rather than edited.
 *
 * `expires_at` is validated `after:now`, so a quote cannot be recorded already
 * expired; the field is optional and an empty one means it never expires.
 *
 * `metadata` is accepted as a free-form array with **no declared shape**, so
 * this form does not invent one for it — a key/value editor here would be
 * guessing at what the carrier integration reads back.
 */
@Component({
  selector: 'app-rate-quote-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    DateTimeFieldComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    ActionButtonComponent,
    AlertComponent,
    EntityLinkComponent,
    EntitySelectComponent,
  ],
  templateUrl: './rate-quote-form.component.html',
})
export class RateQuoteFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly session = inject(SessionStore);
  private readonly permissionService = inject(PermissionService);
  private readonly shipmentLookup = inject(ShippingApiService);
  readonly canReadShipment = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role ?? null, SHIPMENT_PERMISSIONS.show),
  );
  readonly shipmentSource: EntitySelectSource = ({ search }) =>
    this.shipmentLookup.shipmentOptions(search);

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ShippingProvidersApiService);
  private readonly currencies = inject(CurrencyLookupService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionsMap = SHIPPING_RATE_QUOTE_PERMISSIONS;
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  /** Only providers this store has connected; the catalogue is not readable. */
  readonly providerSource: EntitySelectSource = (query) =>
    this.api.providerOptions({ search: query.search });

  readonly currencySource: EntitySelectSource = (query) =>
    this.currencies.activeCurrencies({ search: query.search, per_page: query.per_page });

  readonly form = this.fb.group({
    provider_id: this.fb.control<number | null>(null, Validators.required),
    currency_id: this.fb.control<number | null>(null, Validators.required),
    amount: ['', [Validators.required, Validators.pattern(DECIMAL_PATTERN)]],
    shipment_id: this.fb.control<number | null>(null),
    expires_at: this.fb.control<string>(''),
  });

  private readonly shipmentIdValue = toSignal(this.form.controls.shipment_id.valueChanges, {
    initialValue: null,
  });

  /**
   * The shipment the operator typed, once it can address a record.
   *
   * The control stays a plain id input — the backend takes an id and there is
   * no readable shipment picker on this route — but a value that resolves to a
   * real key gets a link beside it. Empty, zero, or a fractional entry yields
   * `null`, so nothing is offered rather than a link that 404s.
   */
  readonly shipmentLinkId = computed(() => {
    const value = this.shipmentIdValue();
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null;
  });

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  backToList(): void {
    void this.router.navigate(['/shipping-rate-quotes']);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    this.api
      .createRateQuote(
        {
          provider_id: raw.provider_id as number,
          currency_id: raw.currency_id as number,
          amount: raw.amount,
          shipment_id: raw.shipment_id,
          expires_at: raw.expires_at.trim() ? raw.expires_at : null,
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.form.markAsPristine();
          this.toast.success('shippingRateQuotes.form.created');
          this.backToList();
        },
        error: (error: ApiError) => {
          this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
        },
      });
  }
}
