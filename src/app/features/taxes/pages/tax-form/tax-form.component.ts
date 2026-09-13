import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  computed,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { TaxDetail } from '@domain/models/tax.model';
import { GeoLookupService } from '@features/geo/services/geo-lookup.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { translationField } from '@shared/utils/translations';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { TaxesApiService } from '../../services/taxes-api.service';
import { TaxFormValue, toTaxPayload } from './tax-form-payload';
import { AlertComponent } from '@shared/components/alert/alert.component';

const NAME_MAX_LENGTH = 255;
const CODE_MAX_LENGTH = 50;
const RATE_PATTERN = /^(?:100(?:\.0{1,4})?|(?:\d|[1-9]\d)(?:\.\d{1,4})?)$/;

function rateValidator(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value ?? '').trim();
  if (!value) {
    return { required: true };
  }
  return RATE_PATTERN.test(value) ? null : { pattern: true };
}

@Component({
  selector: 'app-tax-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActionButtonComponent,
    AlertComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
    EntitySelectComponent,
    TranslatableInputComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
  ],
  templateUrl: './tax-form.component.html',
  styleUrl: './tax-form.component.scss',
})
export class TaxFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(TaxesApiService);
  private readonly geoLookup = inject(GeoLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly recordId = signal<number | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly isCreateMode = computed(() => this.recordId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'taxes.form.createTitle' : 'taxes.form.editTitle',
  );

  readonly countrySource = (query: { search?: string; per_page: number }) =>
    this.geoLookup.countries(query);

  readonly form = this.fb.group({
    tenant_id: this.fb.control<number | null>(null, Validators.required),
    country_id: this.fb.control<number | null>(null, Validators.required),
    en: this.fb.group({
      name: this.fb.control('', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]),
    }),
    ar: this.fb.group({
      name: this.fb.control('', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]),
    }),
    code: this.fb.control('', [Validators.required, Validators.maxLength(CODE_MAX_LENGTH)]),
    rate: this.fb.control('', [rateValidator]),
    is_active: this.fb.control(true),
  });

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('taxes.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('taxes.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly translatableFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    {
      controlName: 'name',
      label: this.i18n.instant('taxes.form.fields.name'),
      required: true,
    },
  ]);

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  reload(): void {
    const id = this.recordId();
    if (id === null) {
      const tenantId = Number(this.route.snapshot.queryParamMap.get('tenantId'));
      const countryId = Number(this.route.snapshot.queryParamMap.get('countryId'));
      this.form.reset({
        tenant_id: Number.isInteger(tenantId) && tenantId > 0 ? tenantId : null,
        country_id: Number.isInteger(countryId) && countryId > 0 ? countryId : null,
        en: { name: '' },
        ar: { name: '' },
        code: '',
        rate: '',
        is_active: true,
      });
      this.form.markAsPristine();
      this.status.set('ready');
      return;
    }

    this.status.set('loading');
    this.api
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (record) => {
          if (!record) {
            this.status.set('not-found');
            return;
          }
          this.patch(record);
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
    this.submitState.setFormError(null);
    this.trimCode();

    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const payload = toTaxPayload(this.form.getRawValue() as TaxFormValue);
    const id = this.recordId();
    const request =
      id === null
        ? this.api.createRecord(payload, formWriteOptions())
        : this.api.updateRecord(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(id === null ? 'taxes.form.created' : 'taxes.form.updated');
        this.backToList();
      },
      error: (error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.submitState.finish();
          return;
        }
        this.submitState.fail(error, {
          form: this.form,
          defaultMessage: 'errors.generic',
        });
      },
    });
  }

  controlError(path: 'code' | 'rate'): string | null {
    const control = this.form.get(path);
    return control
      ? fieldError(control, {
          pattern: path === 'rate' ? 'taxes.form.validation.rate' : undefined,
        })
      : null;
  }

  backToList(): void {
    void this.router.navigate(['/taxes']);
  }

  private patch(record: TaxDetail): void {
    this.form.reset({
      tenant_id: record.tenant_id,
      country_id: record.country_id ?? null,
      en: { name: translationField(record.translations, 'en', 'name') },
      ar: { name: translationField(record.translations, 'ar', 'name') },
      code: record.code,
      rate: record.rate,
      is_active: record.is_active === 1,
    });

    this.form.markAsPristine();
  }

  private trimCode(): void {
    const current = this.form.controls.code.value;
    const trimmed = current.trim();
    if (current !== trimmed) {
      this.form.controls.code.setValue(trimmed);
    }
  }
}
