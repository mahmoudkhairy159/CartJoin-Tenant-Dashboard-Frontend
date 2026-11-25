import { MoneyPipe } from '@shared/pipes/money.pipe';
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
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  GiftCardPolicyStatus,
  GiftCardPolicyStatusValues,
} from '@domain/enums/gift-card-policy-status';
import {
  GIFT_CARD_AMOUNT_PATTERN,
  GIFT_CARD_POLICY_LIMITS,
  GIFT_CARD_POLICY_TYPES,
  GiftCardPolicy,
  GiftCardPolicyType,
} from '@domain/models/gift-card.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { GiftCardsApiService } from '../../services/gift-cards-api.service';
import { GIFT_CARD_POLICY_PERMISSIONS } from '../../gift-cards.permissions';

/**
 * How gift cards are sold and how they behave — one policy document per card
 * type.
 *
 * Three backend rules shape this form:
 *
 * - **The route segment is the card type's *key*** (`purchased` /
 *   `compensatory`), `whereIn`-constrained — not the backing integer.
 * - **A missing policy is a 404, not a default.** `GiftCardPolicyController`
 *   aborts when no row exists, so "not configured yet" and "no such page" look
 *   identical on the wire. The editor reads a 404 as the former and offers a
 *   blank form, because `update` is an upsert and will create the row.
 * - **The flags come back as booleans and go out as `0 | 1`.** The resource
 *   casts them; the request wants `integer|in:0,1`. Sending `true` is a 422.
 *
 * `maximum_amount` is `gte:minimum_amount`, checked here so the round trip is
 * avoidable.
 */
@Component({
  selector: 'app-gift-card-policies',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './gift-card-policies.component.html',
  styleUrl: './gift-card-policies.component.scss',
})
export class GiftCardPoliciesComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(GiftCardsApiService);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissions = GIFT_CARD_POLICY_PERMISSIONS;
  readonly policyTypes = GIFT_CARD_POLICY_TYPES;
  readonly statuses = GiftCardPolicyStatusValues;
  readonly limits = GIFT_CARD_POLICY_LIMITS;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  /** True when the store has no policy row for this type yet. */
  readonly unconfigured = signal(false);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly selectedType = new FormControl<GiftCardPolicyType>('purchased', {
    nonNullable: true,
  });

  readonly typeLabels = translatedComputed<Readonly<Record<string, string>>>(() => ({
    purchased: this.i18n.instant('giftCardPolicies.types.purchased'),
    compensatory: this.i18n.instant('giftCardPolicies.types.compensatory'),
  }));

  readonly statusLabels = translatedComputed<Readonly<Record<string | number, string>>>(() =>
    Object.fromEntries(
      GiftCardPolicyStatusValues.map((value) => [
        value,
        this.i18n.instant(`giftCardPolicies.statuses.${value}`),
      ]),
    ),
  );

  readonly form = this.fb.group({
    minimum_amount: ['', Validators.pattern(GIFT_CARD_AMOUNT_PATTERN)],
    maximum_amount: ['', Validators.pattern(GIFT_CARD_AMOUNT_PATTERN)],
    approval_threshold: ['', Validators.pattern(GIFT_CARD_AMOUNT_PATTERN)],
    expiry_days: this.fb.control<number | null>(null, Validators.min(1)),
    maximum_cards_per_order: this.fb.control<number>(1, [
      Validators.min(GIFT_CARD_POLICY_LIMITS.minCardsPerOrder),
      Validators.max(GIFT_CARD_POLICY_LIMITS.maxCardsPerOrder),
    ]),
    reservation_ttl_minutes: this.fb.control<number>(15, [
      Validators.min(GIFT_CARD_POLICY_LIMITS.minReservationMinutes),
      Validators.max(GIFT_CARD_POLICY_LIMITS.maxReservationMinutes),
    ]),
    purchase_refundable: this.fb.control(false),
    stacking_enabled: this.fb.control(false),
    notify_on_issue: this.fb.control(false),
    notify_on_redemption: this.fb.control(false),
    notify_before_expiry: this.fb.control(false),
    status: this.fb.control<GiftCardPolicyStatus>(GiftCardPolicyStatus.ACTIVE),
  });

  /** Fixed amounts a buyer may choose; `max:20` entries, each `> 0`. */
  readonly denominations = signal<readonly string[]>([]);
  readonly newDenomination = new FormControl<string>('', { nonNullable: true });
  private readonly denominationsTouched = signal(false);

  readonly canAddDenomination = computed(
    () => this.denominations().length < GIFT_CARD_POLICY_LIMITS.maxDenominations,
  );

  constructor() {
    this.load(this.selectedType.value);

    this.selectedType.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((type) => this.load(type));
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty || this.denominationsTouched();
  }

  addDenomination(): void {
    const value = this.newDenomination.value.trim();
    if (!value || !this.canAddDenomination() || !GIFT_CARD_AMOUNT_PATTERN.test(value)) {
      return;
    }
    if (Number(value) <= 0 || this.denominations().includes(value)) {
      return;
    }

    this.denominations.update((current) => [...current, value]);
    this.denominationsTouched.set(true);
    this.newDenomination.setValue('');
  }

  removeDenomination(index: number): void {
    this.denominations.update((current) => current.filter((_, position) => position !== index));
    this.denominationsTouched.set(true);
  }

  /** `maximum_amount` is `gte:minimum_amount` server-side. */
  hasAmountRangeError(): boolean {
    const min = this.form.controls.minimum_amount.value.trim();
    const max = this.form.controls.maximum_amount.value.trim();
    if (!min || !max) {
      return false;
    }
    return Number(max) < Number(min);
  }

  reload(): void {
    this.load(this.selectedType.value);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      return;
    }
    if (this.hasAmountRangeError()) {
      this.submitState.finish();
      this.submitState.setFormError('giftCardPolicies.errors.amountRange');
      return;
    }

    const raw = this.form.getRawValue();

    this.api
      .updatePolicy(
        this.selectedType.value,
        {
          // The whole document, not a patch: a half-saved policy is harder to
          // reason about than a complete one, and every field is `sometimes`.
          denominations: this.denominations(),
          minimum_amount: raw.minimum_amount.trim() || undefined,
          maximum_amount: raw.maximum_amount.trim() || undefined,
          approval_threshold: raw.approval_threshold.trim() || null,
          expiry_days: raw.expiry_days,
          maximum_cards_per_order: raw.maximum_cards_per_order,
          reservation_ttl_minutes: raw.reservation_ttl_minutes,
          // Booleans in, `0 | 1` out — the request rules want integers.
          purchase_refundable: raw.purchase_refundable ? 1 : 0,
          stacking_enabled: raw.stacking_enabled ? 1 : 0,
          notify_on_issue: raw.notify_on_issue ? 1 : 0,
          notify_on_redemption: raw.notify_on_redemption ? 1 : 0,
          notify_before_expiry: raw.notify_before_expiry ? 1 : 0,
          status: raw.status,
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (policy) => {
          this.submitState.finish();
          this.toast.success('giftCardPolicies.saved');
          if (policy) {
            this.patch(policy);
          } else {
            this.denominationsTouched.set(false);
            this.form.markAsPristine();
          }
          this.unconfigured.set(false);
        },
        error: (error: ApiError) => {
          this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
        },
      });
  }

  private load(type: GiftCardPolicyType): void {
    this.status.set('loading');
    this.unconfigured.set(false);

    this.api
      .showPolicy(type)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (policy) => {
          if (policy) {
            this.patch(policy);
          }
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          // A 404 here means "no policy row yet", not "no such page": the
          // update route is an upsert, so a blank form is the right answer.
          if (error.statusCode === 404) {
            this.resetToDefaults();
            this.unconfigured.set(true);
            this.status.set('ready');
            return;
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  private resetToDefaults(): void {
    this.form.reset({
      minimum_amount: '',
      maximum_amount: '',
      approval_threshold: '',
      expiry_days: null,
      maximum_cards_per_order: 1,
      reservation_ttl_minutes: 15,
      purchase_refundable: false,
      stacking_enabled: false,
      notify_on_issue: false,
      notify_on_redemption: false,
      notify_before_expiry: false,
      status: GiftCardPolicyStatus.ACTIVE,
    });
    this.denominations.set([]);
    this.denominationsTouched.set(false);
  }

  private patch(policy: GiftCardPolicy): void {
    this.form.patchValue({
      minimum_amount: policy.minimum_amount ?? '',
      maximum_amount: policy.maximum_amount ?? '',
      approval_threshold: policy.approval_threshold ?? '',
      expiry_days: policy.expiry_days,
      maximum_cards_per_order: policy.maximum_cards_per_order,
      reservation_ttl_minutes: policy.reservation_ttl_minutes,
      purchase_refundable: policy.purchase_refundable,
      stacking_enabled: policy.stacking_enabled,
      notify_on_issue: policy.notify_on_issue,
      notify_on_redemption: policy.notify_on_redemption,
      notify_before_expiry: policy.notify_before_expiry,
      status: policy.status_id ?? GiftCardPolicyStatus.ACTIVE,
    });
    this.denominations.set(policy.denominations ?? []);
    this.denominationsTouched.set(false);
    this.form.markAsPristine();
  }
}
