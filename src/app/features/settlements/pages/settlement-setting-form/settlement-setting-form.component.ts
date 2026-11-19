import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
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
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { SettlementCadence, SettlementCadenceValues } from '@domain/enums/settlement-cadence';
import {
  SETTLEMENT_CLOSING_DAY_MAX,
  SETTLEMENT_CLOSING_DAY_MIN,
  SETTLEMENT_MONEY_PATTERN,
  SETTLEMENT_PAYOUT_DELAY_MAX,
  SettlementSetting,
  cadenceUsesClosingDay,
} from '@domain/models/settlement.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { TimezoneSelectComponent } from '@shared/components/timezone-select/timezone-select.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { CurrencyLookupService } from '../../../currencies/services/currency-lookup.service';
import { TenantVendorsApiService } from '../../../tenant-vendors/services/tenant-vendors-api.service';
import { SettlementsApiService } from '../../services/settlements-api.service';
import { cadenceLabels } from '../settlement-views';

/**
 * One vendor's settlement schedule.
 *
 * ⚠️ **There is one write route and it is an upsert.** `PUT
 * /settlement-settings` keys on `vendor_id` in the body, so this single form
 * both creates and edits — which is why the vendor picker stays editable when
 * the route carries no id, and is fixed once it does.
 *
 * **The route parameter is a vendor id**, not the setting's own id: a missing
 * setting answers 404, which this page reads as "not configured yet" and
 * offers a blank form for, because the upsert will happily create it.
 *
 * Weekly and biweekly schedules use an ISO weekday. Monthly schedules use a calendar day.
 */
@Component({
  selector: 'app-settlement-setting-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LocalDateTimePipe,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    TimezoneSelectComponent,
  ],
  templateUrl: './settlement-setting-form.component.html',
  styleUrl: './settlement-setting-form.component.scss',
})
export class SettlementSettingFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(SettlementsApiService);
  private readonly vendors = inject(TenantVendorsApiService);
  private readonly currencies = inject(CurrencyLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly cadences = SettlementCadenceValues;
  readonly closingDayMin = SETTLEMENT_CLOSING_DAY_MIN;
  readonly delayMax = SETTLEMENT_PAYOUT_DELAY_MAX;
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  /** The **vendor** id from the route, if any. */
  private readonly vendorId = signal<number | null>(null);
  readonly closedThrough = signal<string | null>(null);
  /** True when the vendor has no setting yet and this will create one. */
  readonly unconfigured = signal(false);

  readonly isCreateMode = computed(() => this.vendorId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode()
      ? 'settlements.settings.form.createTitle'
      : 'settlements.settings.form.editTitle',
  );

  readonly cadenceLabelMap = translatedComputed(() => cadenceLabels(this.i18n));

  readonly vendorSource: EntitySelectSource = this.vendors.pickerSource;

  readonly currencySource: EntitySelectSource = (query) =>
    this.currencies.activeCurrencies({ search: query.search, per_page: query.per_page });

  readonly form = this.fb.group({
    vendor_id: this.fb.control<number | null>(null, Validators.required),
    currency_id: this.fb.control<number | null>(null, Validators.required),
    cadence: this.fb.control<SettlementCadence>(SettlementCadence.MONTHLY, Validators.required),
    timezone: ['', [Validators.required, Validators.maxLength(64)]],
    closing_day: this.fb.control<number | null>(null),
    payout_delay_days: this.fb.control<number | null>(null, [
      Validators.min(0),
      Validators.max(SETTLEMENT_PAYOUT_DELAY_MAX),
    ]),
    minimum_payout_amount: ['', Validators.pattern(SETTLEMENT_MONEY_PATTERN)],
    is_enabled: this.fb.control(true),
  });

  private readonly cadenceValue = signal<SettlementCadence>(SettlementCadence.MONTHLY);
  readonly showsClosingDay = computed(() => cadenceUsesClosingDay(this.cadenceValue()));
  readonly closesOnWeekday = computed(
    () =>
      this.cadenceValue() === SettlementCadence.WEEKLY ||
      this.cadenceValue() === SettlementCadence.BIWEEKLY,
  );
  readonly closingDayMax = computed(() =>
    this.closesOnWeekday() ? 7 : SETTLEMENT_CLOSING_DAY_MAX,
  );

  constructor() {
    this.applyCadence(this.form.controls.cadence.value);
    this.form.controls.cadence.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.applyCadence(value));

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.vendorId.set(numericRouteId(params.get('vendorId')));
      this.reload();
    });
  }

  private applyCadence(cadence: SettlementCadence): void {
    this.cadenceValue.set(cadence);
    const day = this.form.controls.closing_day;
    day.setValidators(
      this.showsClosingDay()
        ? [
            Validators.required,
            Validators.min(this.closingDayMin),
            Validators.max(this.closingDayMax()),
            Validators.pattern(/^\d+$/),
          ]
        : [],
    );
    day.updateValueAndValidity({ emitEvent: false });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  backToList(): void {
    void this.router.navigate(['/settlement-settings']);
  }

  reload(): void {
    const vendorId = this.vendorId();
    this.closedThrough.set(null);
    if (vendorId === null) {
      this.unconfigured.set(false);
      this.status.set('ready');
      return;
    }

    this.status.set('loading');
    this.api
      .showSettingForVendor(vendorId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (setting) => {
          if (!setting) {
            this.startBlank(vendorId);
            return;
          }
          this.patch(setting);
          this.closedThrough.set(setting.schedule_closed_through ?? null);
          this.unconfigured.set(false);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          // 404 means "no schedule for this vendor yet" — and the upsert will
          // create one, so a blank form is the useful answer, not a dead end.
          if (error.statusCode === 404) {
            this.startBlank(vendorId);
            return;
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();

    this.api
      .upsertSetting(
        {
          vendor_id: raw.vendor_id as number,
          currency_id: raw.currency_id as number,
          cadence: raw.cadence,
          timezone: raw.timezone.trim(),
          // Sent only when the cadence actually uses it.
          ...(cadenceUsesClosingDay(raw.cadence) ? { closing_day: raw.closing_day } : {}),
          payout_delay_days: raw.payout_delay_days,
          minimum_payout_amount: raw.minimum_payout_amount.trim() || null,
          // A `0 | 1` tinyint, not a boolean.
          is_enabled: raw.is_enabled ? 1 : 0,
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.form.markAsPristine();
          this.toast.success('settlements.settings.saved');
          this.backToList();
        },
        error: (error: ApiError) => {
          this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
        },
      });
  }

  private startBlank(vendorId: number): void {
    this.form.patchValue({ vendor_id: vendorId });
    this.form.markAsPristine();
    this.unconfigured.set(true);
    this.status.set('ready');
  }

  private patch(setting: SettlementSetting): void {
    const cadence = (setting.cadence as SettlementCadence) ?? SettlementCadence.MONTHLY;
    this.form.patchValue({
      vendor_id: setting.vendor_id,
      currency_id: setting.currency_id,
      cadence,
      timezone: setting.timezone ?? '',
      closing_day: setting.closing_day,
      payout_delay_days: setting.payout_delay_days,
      minimum_payout_amount: setting.minimum_payout_amount ?? '',
      is_enabled: setting.is_enabled === 1,
    });
    this.form.markAsPristine();
  }
}
