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
import {
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { combineLatest } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { LatLng } from '@core/maps/geocoding.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { TenantBranch } from '@domain/models/tenant-branch.model';
import { BranchAddressType } from '@domain/enums/branch-address-type';
import { GeoCascadeComponent } from '@features/geo/components/geo-cascade/geo-cascade.component';
import {
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { LocationPickerFieldComponent } from '@shared/components/location-picker/location-picker-field.component';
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
import { phoneE164Validator } from '@shared/validators/phone-e164.validator';
import {
  optionalTenantEmailValidators,
  tenantNameValidators,
} from '@shared/validators/tenant.validators';
import {
  TenantBranchCreatePayload,
  TenantBranchUpdatePayload,
} from '../../models/tenant-branch-payload.model';
import {
  TenantBranchFormValue,
  toTenantBranchCreatePayload,
  toTenantBranchUpdatePayload,
} from './tenant-branch-form-payload';
import { TenantBranchesApiService } from '../../services/tenant-branches-api.service';
import { numericRouteId } from '@shared/utils/route-params';
import { PageStatus } from '@shared/utils/page-status';
import { AlertComponent } from '@shared/components/alert/alert.component';

const BRANCH_ADDRESS_MAX_LENGTH = 5000;
const BRANCH_ADDRESS_PHONE_MAX_LENGTH = 255;
const BRANCH_POSTAL_CODE_MAX_LENGTH = 255;

/**
 * Coerces the API's `DECIMAL(10,7)` strings into the numeric pair the map
 * picker holds, rejecting a half-present or unparseable coordinate.
 */
function toLatLng(
  latitude: string | number | null | undefined,
  longitude: string | number | null | undefined,
): LatLng | null {
  if (latitude == null || longitude == null) {
    return null;
  }

  const lat = Number(latitude);
  const lng = Number(longitude);

  return Number.isFinite(lat) && Number.isFinite(lng) ? { latitude: lat, longitude: lng } : null;
}

/** The locales the branch form edits, in render order. */
const BRANCH_LOCALES = ['en', 'ar'] as const;

/**
 * Bounds the picked point to real coordinates. The map cannot produce an
 * out-of-range value, but the manual fallback (no Maps key) can.
 */
function latLngRangeValidator(): ValidatorFn {
  return (control) => {
    const value = control.value as LatLng | null;
    if (!value) {
      return null;
    }

    const inRange =
      value.latitude >= -90 &&
      value.latitude <= 90 &&
      value.longitude >= -180 &&
      value.longitude <= 180;

    return inRange ? null : { latLngRange: true };
  };
}

@Component({
  selector: 'app-tenant-branch-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlertComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    GeoCascadeComponent,
    LocationPickerFieldComponent,
    TranslatableInputComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
  ],
  templateUrl: './tenant-branch-form.component.html',
  styleUrl: './tenant-branch-form.component.scss',
})
export class TenantBranchFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly branchesApi = inject(TenantBranchesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly branchId = signal<number | null>(null);
  /** Owning tenant shown as read-only context on edit (FR-022). */
  readonly owningTenant = signal<{ name: string; slug: string; image_url: string | null } | null>(
    null,
  );
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly isCreateMode = computed(() => this.branchId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'tenantBranches.form.createTitle' : 'tenantBranches.form.editTitle',
  );
  readonly submitLabelKey = computed(() =>
    this.isCreateMode() ? 'tenantBranches.actions.save' : 'tenantBranches.actions.update',
  );

  readonly form = this.fb.group({
    en: this.localeGroup(),
    ar: this.localeGroup(),
    address: this.addressGroup(),
    phone: ['', [phoneE164Validator()]],
    email: ['', optionalTenantEmailValidators()],
  });

  readonly branchLocales = BRANCH_LOCALES;
  readonly addressType = BranchAddressType;

  /**
   * What the location pill shows for an already-saved point: the branch's own
   * address text, so an edit screen reads "12 Nile St, Cairo" rather than a
   * pair of decimals. Recomputed on every address edit.
   */
  readonly locationLabel = signal<string | null>(null);

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('tenantBranches.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('tenantBranches.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly nameFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    {
      controlName: 'name',
      label: this.i18n.instant('tenantBranches.form.fields.name'),
      required: true,
    },
  ]);

  readonly addressFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    {
      controlName: 'address',
      label: this.i18n.instant('tenantBranches.form.fields.address'),
      required: true,
      multiline: true,
      rows: 3,
    },
  ]);

  constructor() {
    combineLatest([this.route.paramMap, this.route.queryParamMap])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([params, queryParams]) => {
        this.branchId.set(numericRouteId(params.get('id')));
        this.reload();
      });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  reload(): void {
    const id = this.branchId();
    if (id === null) {
      this.form.reset();
      this.status.set('ready');
      return;
    }

    this.status.set('loading');
    this.branchesApi
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (branch) => {
          if (!branch) {
            this.status.set('not-found');
            return;
          }
          this.patchBranch(branch);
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

    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const writeOptions = formWriteOptions();
    const id = this.branchId();
    const request =
      id === null
        ? this.branchesApi.create(this.toCreatePayload(), writeOptions)
        : this.branchesApi.update(id, this.toUpdatePayload(), writeOptions);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(
          id === null ? 'tenantBranches.form.created' : 'tenantBranches.form.updated',
        );
        void this.router.navigate(['/tenant-branches'], {
        });
      },
      error: (error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.submitState.finish();
          return;
        }
        this.submitState.fail(error, {
          form: this.form,
          validationAliases: {
            'address.latitude': 'address.location',
            'address.longitude': 'address.location',
          },
          defaultMessage: 'errors.generic',
        });
      },
    });
  }

  controlError(path: 'phone' | 'email'): string | null {
    const control = this.form.get(path);
    return control ? fieldError(control) : null;
  }

  addressError(controlName: keyof typeof this.form.controls.address.controls): string | null {
    return fieldError(this.form.controls.address.controls[controlName]);
  }

  backToList(): void {
    void this.router.navigate(['/tenant-branches'], {
    });
  }

  /**
   * The map reverse-geocodes the dropped pin once per locale. Each result is
   * written into that locale's address field and marked dirty so the operator
   * can see — and edit — exactly what will be saved.
   */
  applyGeocodedAddresses(addresses: Partial<Record<string, string>>): void {
    for (const locale of BRANCH_LOCALES) {
      const resolved = addresses[locale];
      if (!resolved) {
        continue;
      }

      const control = this.form.get(`address.${locale}.address`);
      control?.setValue(resolved);
      control?.markAsDirty();

      if (locale === this.i18n.language()) {
        this.locationLabel.set(resolved);
      }
    }
  }

  private localeGroup() {
    return this.fb.group({
      name: ['', tenantNameValidators()],
    });
  }

  private addressLocaleGroup() {
    return this.fb.group({
      address: [
        '',
        [Validators.required, Validators.maxLength(BRANCH_ADDRESS_MAX_LENGTH)],
      ],
    });
  }

  private addressGroup() {
    return this.fb.group({
      en: this.addressLocaleGroup(),
      ar: this.addressLocaleGroup(),
      type: this.fb.control<BranchAddressType | null>(null),
      phone: ['', [Validators.maxLength(BRANCH_ADDRESS_PHONE_MAX_LENGTH)]],
      postal_code: ['', [Validators.maxLength(BRANCH_POSTAL_CODE_MAX_LENGTH)]],
      country_id: this.fb.control<number | null>(null),
      state_id: this.fb.control<number | null>(null),
      city_id: this.fb.control<number | null>(null),
      // One control for the pair: a half-picked location is not a location, and
      // the map hands both numbers back together.
      location: this.fb.control<LatLng | null>(null, {
        validators: [Validators.required, latLngRangeValidator()],
      }),
    });
  }

  /** Pre-fills from the detail payload; `translations` always arrives on show. */
  private patchBranch(branch: TenantBranch): void {
    const addressTranslations = branch.address?.translations;

    this.form.reset({
      en: {
        name: translationField(branch.translations, 'en', 'name'),
      },
      ar: {
        name: translationField(branch.translations, 'ar', 'name'),
      },
      address: {
        en: { address: translationField(addressTranslations, 'en', 'address') },
        ar: { address: translationField(addressTranslations, 'ar', 'address') },
        type: branch.address?.type ?? null,
        phone: branch.address?.phone ?? '',
        postal_code: branch.address?.postal_code ?? '',
        country_id: branch.address?.country_id ?? null,
        state_id: branch.address?.state_id ?? null,
        city_id: branch.address?.city_id ?? null,
        // Decimal strings off the wire; the picker's value is numeric.
        location: toLatLng(branch.address?.latitude, branch.address?.longitude),
      },
      // Phone and email are never returned (B-001). They are left blank, and
      // the update payload omits them unless the operator types — a blank
      // field must not erase a stored number. See FR-028.
      phone: '',
      email: '',
    });

    // Read the location back in the UI language, falling back to the other
    // locale so a half-translated branch still shows something.
    this.locationLabel.set(
      translationField(addressTranslations, this.i18n.language(), 'address') ||
        translationField(addressTranslations, BRANCH_LOCALES[0], 'address') ||
        null,
    );
    this.form.markAsPristine();
  }

  private formValue(): TenantBranchFormValue {
    return this.form.getRawValue();
  }

  private toCreatePayload(): TenantBranchCreatePayload {
    return toTenantBranchCreatePayload(this.formValue());
  }

  private toUpdatePayload(): TenantBranchUpdatePayload {
    return toTenantBranchUpdatePayload(this.formValue(), {
      phone: this.form.controls.phone.dirty,
      email: this.form.controls.email.dirty,
    });
  }
}
