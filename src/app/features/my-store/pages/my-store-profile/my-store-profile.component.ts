import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Tenant, TenantUpdatePayload } from '@domain/models/tenant.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { AvatarFieldComponent } from '@shared/components/avatar-field/avatar-field.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { InfoCardComponent, InfoCardRow } from '@shared/components/info-card/info-card.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import {
  optionalTenantEmailValidators,
  tenantNameValidators,
  tenantPhoneValidators,
  validateTenantLogo,
} from '@shared/validators/tenant.validators';
import { PageStatus } from '@shared/utils/page-status';
import { MY_STORE_PERMISSIONS } from '../../my-store.permissions';
import { MyStoreApiService } from '../../services/my-store-api.service';

/**
 * The store's own profile — read and edit on one screen.
 *
 * The platform-admin dashboard splits this into a list, a detail page and a
 * form, because it manages many tenants. Here there is exactly one record and
 * the operator arrives to change their own details, so a separate read-only stop
 * on the way to the form would be a click that teaches nothing.
 *
 * Four fields the platform-admin form writes are **read-only** here and shown as
 * facts rather than inputs: `code`, `type`, `is_active` and the slug.
 * `UpdateTenantRequest` accepts none of them — a store renames itself and
 * updates its contact details, but does not change its own plan, reactivate
 * itself, or pick its own identifier.
 */
@Component({
  selector: 'app-my-store-profile',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    HasPermissionDirective,
    ActionButtonComponent,
    AlertComponent,
    AvatarFieldComponent,
    ErrorStateComponent,
    InfoCardComponent,
    LoadingBlockComponent,
    TranslatableInputComponent,
  ],
  templateUrl: './my-store-profile.component.html',
})
export class MyStoreProfileComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(MyStoreApiService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionKeys = MY_STORE_PERMISSIONS;
  readonly validateLogo = validateTenantLogo;

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly tenant = signal<Tenant | null>(null);
  readonly logoFile = signal<File | null>(null);
  readonly logoError = signal<string | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly currentImageUrl = computed(() => this.tenant()?.image_url ?? null);

  /** The fields the store cannot change, rendered as facts. */
  readonly facts = computed<readonly InfoCardRow[]>(() => {
    const tenant = this.tenant();
    const dash = this.i18n.instant('myStore.detail.emptyValue');
    if (!tenant) {
      return [];
    }
    return [
      { label: this.i18n.instant('myStore.detail.fields.code'), value: tenant.code ?? dash },
      { label: this.i18n.instant('myStore.detail.fields.slug'), value: tenant.slug || dash },
      {
        label: this.i18n.instant('myStore.detail.fields.customers'),
        value: tenant.users_count ?? dash,
      },
    ];
  });

  readonly locales = computed<readonly TranslatableLocale[]>(() => {
    this.i18n.catalogueVersion();
    return [
      { code: 'en', label: this.i18n.instant('myStore.form.locales.en'), dir: 'ltr' },
      { code: 'ar', label: this.i18n.instant('myStore.form.locales.ar'), dir: 'rtl' },
    ];
  });

  readonly fields = computed<readonly TranslatableInputField[]>(() => {
    this.i18n.catalogueVersion();
    return [
      {
        controlName: 'name',
        label: this.i18n.instant('myStore.form.fields.name'),
        required: true,
      },
    ];
  });

  readonly form = this.fb.group({
    en: this.fb.group({ name: ['', tenantNameValidators()] }),
    ar: this.fb.group({ name: ['', tenantNameValidators()] }),
    email: ['', [...optionalTenantEmailValidators(), Validators.maxLength(255)]],
    phone: ['', tenantPhoneValidators()],
  });

  constructor() {
    this.load();
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty || this.logoFile() !== null;
  }

  reload(): void {
    this.load();
  }

  onLogoFile(file: File | null): void {
    this.logoFile.set(file);
  }

  onLogoValidation(message: string | null): void {
    this.logoError.set(message);
  }

  error(controlName: 'email' | 'phone'): string | null {
    return fieldError(this.form.controls[controlName]);
  }

  submit(): void {
    if (this.logoError() || !this.submitState.begin(this.form)) {
      return;
    }

    const raw = this.form.getRawValue();
    const payload: TenantUpdatePayload = {
      en: { name: raw.en.name },
      ar: { name: raw.ar.name },
      email: raw.email.trim() || null,
      phone: raw.phone,
    };

    const file = this.logoFile();
    const request = file
      ? this.api.update(toFormData(payload, file))
      : this.api.update(payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (tenant) => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.logoFile.set(null);
        if (tenant) {
          this.tenant.set(tenant);
          this.patch(tenant);
        }
        this.toast.success('myStore.form.updated');
      },
      error: (error: ApiError) =>
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' }),
    });
  }

  private load(): void {
    this.status.set('loading');

    this.api
      .show()
      .pipe(
        tap((tenant) => {
          if (!tenant) {
            this.errorMessage.set('errors.generic');
            this.status.set('error');
            return;
          }
          this.tenant.set(tenant);
          this.patch(tenant);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private patch(tenant: Tenant): void {
    this.form.reset({
      en: { name: translationName(tenant, 'en') },
      ar: { name: translationName(tenant, 'ar') },
      email: tenant.email ?? '',
      phone: tenant.phone ?? '',
    });
    this.form.markAsPristine();
  }
}

/**
 * `translations` arrives unconditionally, so both locale names pre-fill.
 * The top-level `name` is whichever locale the request resolved to, and is the
 * fallback when a locale row is genuinely missing.
 */
function translationName(tenant: Tenant, locale: 'en' | 'ar'): string {
  return tenant.translations?.find((row) => row.locale === locale)?.name ?? tenant.name ?? '';
}

/** A logo makes the update multipart; the service adds the `_method` override. */
function toFormData(payload: TenantUpdatePayload, file: File): FormData {
  const body = new FormData();
  body.append('en[name]', payload.en.name);
  body.append('ar[name]', payload.ar.name);
  body.append('phone', payload.phone);
  if (payload.email) {
    body.append('email', payload.email);
  }
  body.append('image', file);
  return body;
}
