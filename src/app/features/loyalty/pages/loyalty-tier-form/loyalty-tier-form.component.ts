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

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  LoyaltyQualificationMetric,
  LoyaltyQualificationMetricValues,
} from '@domain/enums/loyalty-qualification-metric';
import {
  LOYALTY_CODE_MAX_LENGTH,
  LOYALTY_CODE_PATTERN,
  LoyaltyTierDetail,
  LoyaltyTierPayload,
} from '@domain/models/loyalty.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { dateRangeValidator } from '@shared/forms/date-range.validator';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { LoyaltyApiService } from '../../services/loyalty-api.service';
import { metricLabels } from '../loyalty-views';

/**
 * Create or edit a loyalty tier.
 *
 * **`translations` is a list of rows, not a locale map.** The backend wants
 * `[{locale, name, description}]` with at least one row, unlike every other
 * translatable resource on this surface. The form still uses the shared
 * locale-tab control — a map is the better editing shape — and converts to
 * rows on submit, dropping locales the operator left blank.
 *
 * ⚠️ **The edit form cannot round-trip two fields.** `GET /loyalty/tiers/{id}`
 * is hand-built and omits `status` *and* `sort_order`, so an existing tier's
 * position cannot be shown. The control is therefore left blank on edit and
 * sent only when the operator types one — submitting the blank would be
 * submitting a guess.
 */
@Component({
  selector: 'app-loyalty-tier-form',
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
    TranslatableInputComponent,
  ],
  templateUrl: './loyalty-tier-form.component.html',
  styleUrl: './loyalty-tier-form.component.scss',
})
export class LoyaltyTierFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(LoyaltyApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly codeMaxLength = LOYALTY_CODE_MAX_LENGTH;
  readonly metrics = LoyaltyQualificationMetricValues;
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  private readonly publicId = signal<string | null>(null);
  /** The key string the show route returns, displayed read-only on edit. */
  readonly storedMetric = signal<string | null>(null);

  readonly isCreateMode = computed(() => this.publicId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'loyalty.tiers.form.createTitle' : 'loyalty.tiers.form.editTitle',
  );

  readonly metricLabelMap = translatedComputed(() => metricLabels(this.i18n));

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('loyalty.tiers.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('loyalty.tiers.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly translatableFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    {
      // Deliberately not marked required, unlike every other translatable
      // resource here: `translations` is `required|array|min:1`, so the
      // backend wants a name in **one** locale, not both. Marking it required
      // would put a `required` validator on each locale's input and make the
      // form refuse what the API accepts; `submit` enforces the real rule.
      controlName: 'name',
      label: this.i18n.instant('loyalty.tiers.form.fields.name'),
    },
    {
      controlName: 'description',
      label: this.i18n.instant('loyalty.tiers.form.fields.description'),
      multiline: true,
      rows: 4,
    },
  ]);

  readonly form = this.fb.group(
    {
      code: [
        '',
        [
          Validators.required,
          Validators.maxLength(LOYALTY_CODE_MAX_LENGTH),
          Validators.pattern(LOYALTY_CODE_PATTERN),
        ],
      ],
      qualification_metric: this.fb.control<LoyaltyQualificationMetric>(
        LoyaltyQualificationMetric.ROLLING_POINTS,
        Validators.required,
      ),
      threshold_value: this.fb.control<number>(0, [Validators.required, Validators.min(0)]),
      earn_multiplier_numerator: this.fb.control<number>(1, [
        Validators.required,
        Validators.min(1),
      ]),
      earn_multiplier_denominator: this.fb.control<number>(1, [
        Validators.required,
        Validators.min(1),
      ]),
      evaluation_window_days: this.fb.control<number | null>(null, Validators.min(1)),
      grace_period_days: this.fb.control<number | null>(null, Validators.min(0)),
      benefit_codes: this.fb.control<string>(''),
      sort_order: this.fb.control<number | null>(null, Validators.min(1)),
      effective_from: this.fb.control<string>(''),
      effective_to: this.fb.control<string>(''),
      en: this.fb.group({
        name: this.fb.control('', Validators.maxLength(255)),
        description: this.fb.control(''),
      }),
      ar: this.fb.group({
        name: this.fb.control('', Validators.maxLength(255)),
        description: this.fb.control(''),
      }),
    },
    // `after:effective_from` is a backend rule; failing it here costs a round trip.
    { validators: dateRangeValidator('effective_from', 'effective_to') },
  );

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.publicId.set(params.get('id'));
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  backToList(): void {
    void this.router.navigate(['/loyalty/tiers']);
  }

  reload(): void {
    const id = this.publicId();
    if (id === null) {
      this.status.set('ready');
      return;
    }

    this.status.set('loading');
    this.api
      .showTier(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (tier) => {
          if (!tier) {
            this.status.set('not-found');
            return;
          }
          this.patch(tier);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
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
    const translations = [
      { locale: 'en', name: raw.en.name.trim(), description: blankToNull(raw.en.description) },
      { locale: 'ar', name: raw.ar.name.trim(), description: blankToNull(raw.ar.description) },
      // `translations.*.name` is required per row, so a locale with no name is
      // omitted rather than sent with an empty string.
    ].filter((row) => row.name.length > 0);

    if (translations.length === 0) {
      this.submitState.setFormError('loyalty.tiers.form.errors.translationRequired');
      return;
    }

    const payload: LoyaltyTierPayload = {
      code: raw.code.trim(),
      // On edit the metric is deliberately **not** sent: the show route
      // returns it as a key string with no client-side mapping back to the
      // integer, so sending the control's default would silently rewrite the
      // tier's qualification rule. Every update field is `sometimes`, so
      // omitting it keeps what is stored.
      ...(this.isCreateMode() ? { qualification_metric: raw.qualification_metric } : {}),
      threshold_value: raw.threshold_value,
      earn_multiplier_numerator: raw.earn_multiplier_numerator,
      earn_multiplier_denominator: raw.earn_multiplier_denominator,
      ...(raw.evaluation_window_days !== null
        ? { evaluation_window_days: raw.evaluation_window_days }
        : {}),
      ...(raw.grace_period_days !== null ? { grace_period_days: raw.grace_period_days } : {}),
      benefit_codes: splitBenefitCodes(raw.benefit_codes),
      // Omitted rather than guessed on edit — the show route does not return it.
      ...(raw.sort_order !== null ? { sort_order: raw.sort_order } : {}),
      effective_from: blankToNull(raw.effective_from),
      effective_to: blankToNull(raw.effective_to),
      translations,
    };

    const id = this.publicId();
    const request =
      id === null
        ? this.api.createTier(payload, formWriteOptions())
        : this.api.updateTier(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(id === null ? 'loyalty.tiers.created' : 'loyalty.tiers.updated');
        this.backToList();
      },
      error: (error: ApiError) => {
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
      },
    });
  }

  private patch(tier: LoyaltyTierDetail): void {
    const en = tier.translations.find((row) => row.locale === 'en');
    const ar = tier.translations.find((row) => row.locale === 'ar');

    this.form.patchValue({
      code: tier.code,
      threshold_value: tier.threshold_value,
      earn_multiplier_numerator: tier.earn_multiplier_numerator,
      earn_multiplier_denominator: tier.earn_multiplier_denominator,
      evaluation_window_days: tier.evaluation_window_days,
      grace_period_days: tier.grace_period_days,
      benefit_codes: tier.benefit_codes.join(', '),
      effective_from: toDateInputValue(tier.effective_from),
      effective_to: toDateInputValue(tier.effective_to),
      en: { name: en?.name ?? '', description: en?.description ?? '' },
      ar: { name: ar?.name ?? '', description: ar?.description ?? '' },
    });

    // `qualification_metric` is not patched and not submitted on edit — see
    // the note in `submit`. The stored key string is shown read-only instead.
    this.storedMetric.set(tier.qualification_metric);
    this.form.markAsPristine();
  }
}

function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** `benefit_codes.*` is `string|max:64|distinct` — a comma list, de-duplicated. */
function splitBenefitCodes(value: string): string[] {
  return [
    ...new Set(
      value
        .split(',')
        .map((code) => code.trim())
        .filter((code) => code.length > 0),
    ),
  ];
}

function toDateInputValue(iso: string | null): string {
  return iso ? iso.slice(0, 10) : '';
}
