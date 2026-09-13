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
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatRadioModule } from '@angular/material/radio';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { startWith } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { PermissionGroupView } from '@domain/models/permission-catalogue.model';
import { TenantRole } from '@domain/models/tenant-role.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { PermissionMatrixComponent } from '@shared/components/permission-matrix/permission-matrix.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { TenantPermissionsApiService } from '../../services/tenant-permissions-api.service';
import { TenantRolesApiService } from '../../services/tenant-roles-api.service';
import { AlertComponent } from '@shared/components/alert/alert.component';

@Component({
  selector: 'app-tenant-role-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActionButtonComponent,
    AlertComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatRadioModule,
    TranslatableInputComponent,
    PermissionMatrixComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
  ],
  templateUrl: './tenant-role-form.component.html',
  styleUrl: './tenant-role-form.component.scss',
})
export class TenantRoleFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly rolesApi = inject(TenantRolesApiService);
  private readonly permissionsApi = inject(TenantPermissionsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly rolePermissionType = TenantRolePermissionType;
  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly roleId = signal<number | null>(null);
  readonly permissionGroups = signal<readonly PermissionGroupView[]>([]);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly isCreate = computed(() => this.roleId() === null);
  readonly titleKey = computed(() =>
    this.isCreate() ? 'tenantRoles.form.createTitle' : 'tenantRoles.form.editTitle',
  );
  readonly submitLabelKey = computed(() =>
    this.isCreate() ? 'tenantRoles.actions.save' : 'tenantRoles.actions.update',
  );
  readonly isCustom = signal(true);
  readonly locales = computed<readonly TranslatableLocale[]>(() => {
    this.i18n.catalogueVersion();
    return [
      { code: 'en', label: this.i18n.instant('tenantRoles.form.locales.en'), dir: 'ltr' },
      { code: 'ar', label: this.i18n.instant('tenantRoles.form.locales.ar'), dir: 'rtl' },
    ];
  });
  readonly fields = computed<readonly TranslatableInputField[]>(() => {
    this.i18n.catalogueVersion();
    return [
      {
        controlName: 'name',
        label: this.i18n.instant('tenantRoles.form.fields.name'),
        required: true,
      },
      {
        controlName: 'description',
        label: this.i18n.instant('tenantRoles.form.fields.description'),
        multiline: true,
        rows: 4,
      },
    ];
  });

  readonly form = this.fb.group({
    en: this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(255)]],
      description: ['', [optionalDescriptionValidator]],
    }),
    ar: this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(255)]],
      description: ['', [optionalDescriptionValidator]],
    }),
    permission_type: this.fb.control<TenantRolePermissionType>(TenantRolePermissionType.CUSTOM, {
      validators: [Validators.required],
    }),
    permissions: this.fb.control<readonly string[]>([]),
  });

  constructor() {
    this.form.controls.permission_type.valueChanges
      .pipe(
        startWith(this.form.controls.permission_type.value),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((value) => {
        this.isCustom.set(value === TenantRolePermissionType.CUSTOM);
        if (value === TenantRolePermissionType.ALL) {
          this.form.controls.permissions.setErrors(null);
        }
      });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      // No tenant control: create and edit both act on the acting store, which
      // the controller derives from the token. The payloads are identical.
      this.roleId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  reload(): void {
    this.status.set('loading');
    this.permissionsApi
      .catalogue()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (groups) => {
          this.permissionGroups.set(groups);
          const id = this.roleId();
          if (id === null) {
            this.status.set('ready');
          } else {
            this.loadRole(id);
          }
        },
        error: (error: ApiError) => {
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  submit(): void {
    this.applyPermissionRequirement();
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    const id = this.roleId();
    const payload = this.rolesApi.toPayload({
      en: raw.en,
      ar: raw.ar,
      permission_type: raw.permission_type,
      permissions: raw.permissions,
    });
    const request =
      id === null
        ? this.rolesApi.create(payload, formWriteOptions())
        : this.rolesApi.update(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(id === null ? 'tenantRoles.form.created' : 'tenantRoles.form.updated');
        void this.router.navigate(['/tenant-roles']);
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

  onPermissionSelection(keys: readonly string[]): void {
    this.form.controls.permissions.setValue([...keys]);
    this.form.controls.permissions.markAsDirty();
    this.form.controls.permissions.setErrors(null);
  }

  permissionError(): string | null {
    return fieldError(this.form.controls.permissions);
  }

  backToList(): void {
    void this.router.navigate(['/tenant-roles']);
  }

  private loadRole(id: number): void {
    this.rolesApi
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (role) => {
          if (!role) {
            this.status.set('not-found');
            return;
          }
          this.patchRole(role);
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

  private patchRole(role: TenantRole): void {
    this.form.reset({
      en: translationValue(role, 'en'),
      ar: translationValue(role, 'ar'),
      permission_type: role.permission_type,
      permissions: role.permissions ?? [],
    });
    this.form.markAsPristine();
  }

  private applyPermissionRequirement(): void {
    const permissions = this.form.controls.permissions;
    if (this.form.controls.permission_type.value !== TenantRolePermissionType.CUSTOM) {
      permissions.setErrors(null);
      return;
    }
    if (permissions.value.length === 0) {
      permissions.setErrors({ required: true });
      permissions.markAsTouched();
    }
  }
}

function optionalDescriptionValidator(control: AbstractControl): ValidationErrors | null {
  const value = typeof control.value === 'string' ? control.value.trim() : '';
  if (!value) return null;
  if (value.length < 3) return { minlength: { requiredLength: 3, actualLength: value.length } };
  if (value.length > 5000)
    return { maxlength: { requiredLength: 5000, actualLength: value.length } };
  return null;
}

function translationValue(
  role: TenantRole,
  locale: 'en' | 'ar',
): { name: string; description: string } {
  const translation = role.translations.find((item) => item.locale === locale);
  return {
    name: translation?.name ?? (locale === 'en' ? role.name : ''),
    description: translation?.description ?? '',
  };
}
