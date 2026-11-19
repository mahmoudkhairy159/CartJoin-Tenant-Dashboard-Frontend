import { PlanActionStatusComponent, TenantFeatureAccessStore, planErrorKey } from '@core/authorization/tenant-feature-access.store';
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
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription, distinctUntilChanged, of, startWith } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { TenantAdminAddressType } from '@domain/enums/tenant-admin-address-type';
import { TenantAdmin } from '@domain/models/tenant-admin.model';
import { TenantRolesApiService } from '@features/tenant-roles/services/tenant-roles-api.service';
import { TENANT_ROLE_PERMISSIONS } from '@features/tenant-roles/tenant-roles.permissions';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AvatarFieldComponent } from '@shared/components/avatar-field/avatar-field.component';
import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { dateBeforeTodayMax } from '@shared/utils/picker-value';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { GeoCascadeComponent } from '@features/geo/components/geo-cascade/geo-cascade.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { PasswordFieldComponent } from '@shared/components/password-field/password-field.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { emptyPaginated, positiveIntegerQueryValue } from '@shared/utils/list-query';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import {
  adminEmailValidators,
  adminPasswordConfirmationValidators,
  adminPasswordValidators,
  adminPhoneValidators,
  optionalAdminBirthDateValidators,
} from '@shared/validators/admin-auth.validators';
import { validateTenantAdminAvatar } from '@shared/validators/tenant.validators';
import { TenantAdminsApiService } from '../../services/tenant-admins-api.service';
import { AlertComponent } from '@shared/components/alert/alert.component';
import {
  TenantAdminFormValue,
  toTenantAdminCreatePayload,
  toTenantAdminUpdatePayload,
} from './tenant-admin-form-payload';

@Component({
  selector: 'app-tenant-admin-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PlanActionStatusComponent,
    ActionButtonComponent,
    AlertComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    AvatarFieldComponent,
    DateFieldComponent,
    EntitySelectComponent,
    GeoCascadeComponent,
    PasswordFieldComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    HasPermissionDirective,
  ],
  templateUrl: './tenant-admin-form.component.html',
  styleUrl: './tenant-admin-form.component.scss',
})
export class TenantAdminFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly adminsApi = inject(TenantAdminsApiService);
  private readonly rolesApi = inject(TenantRolesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly access = inject(TenantFeatureAccessStore);
  readonly initialActive = signal(false);
  private readonly submitState = createAsyncFormSubmit();
  private roleOptionsSubscription: Subscription | null = null;
  private patching = false;

  readonly addressType = TenantAdminAddressType;
  readonly createRolePermission = TENANT_ROLE_PERMISSIONS.create;
  readonly validateAvatar = validateTenantAdminAvatar;
  readonly selected_role_id = signal<DropdownOption | null>(null);
  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly adminId = signal<number | null>(null);
  readonly currentImageUrl = signal<string | null>(null);
  readonly avatarFile = signal<File | null>(null);
  readonly avatarError = signal<string | null>(null);
  readonly birthDateMax = dateBeforeTodayMax();
  readonly roleAvailability = signal<'loading' | 'available' | 'empty' | 'error'>('loading');
  readonly roleOptions = signal<readonly DropdownOption[]>([]);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly isCreate = computed(() => this.adminId() === null);
  readonly titleKey = computed(() =>
    this.isCreate() ? 'tenantAdmins.form.createTitle' : 'tenantAdmins.form.editTitle',
  );
  readonly submitLabelKey = computed(() =>
    this.isCreate() ? 'tenantAdmins.actions.save' : 'tenantAdmins.actions.update',
  );
  readonly passwordLabelKey = computed(() =>
    this.isCreate() ? 'tenantAdmins.form.fields.password' : 'tenantAdmins.form.fields.newPassword',
  );
  /**
   * The store's own roles, loaded once rather than per keystroke.
   *
   * `role_id` is validated against `tenant_roles` scoped to the acting tenant,
   * so the set is small and fixed for the session — searching it client-side
   * beats a request per character.
   */
  readonly roleSource: EntitySelectSource = (query) =>
    of(roleDropdownPage(this.roleOptions(), query));

  readonly form = this.fb.group({
    role_id: this.fb.control<number | null>(null, { validators: [Validators.required] }),
    name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(256)]],
    email: ['', [...adminEmailValidators(), Validators.maxLength(255)]],
    phone: ['', adminPhoneValidators()],
    username: ['', [optionalTenantAdminTextValidator(3, 256)]],
    birth_date: ['', optionalAdminBirthDateValidators()],
    password: ['', adminPasswordValidators('password_confirmation')],
    password_confirmation: ['', adminPasswordConfirmationValidators()],
    is_active: this.fb.control<0 | 1>(1, { validators: [Validators.required] }),
    blocked: this.fb.control<0 | 1>(0, { validators: [Validators.required] }),
    address: this.fb.group({
      type: this.fb.control<TenantAdminAddressType | null>(null),
      phone: [''],
      address: ['', [Validators.maxLength(5000)]],
      postal_code: ['', [Validators.maxLength(255)]],
      // Geography. All three are optional to the platform, but they must agree
      // with each other when supplied — the cascade enforces that by clearing
      // every level below a changed parent.
      country_id: this.fb.control<number | null>(null),
      state_id: this.fb.control<number | null>(null),
      city_id: this.fb.control<number | null>(null),
    }),
  });

  constructor() {
    this.form.controls.password_confirmation.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.form.controls.password.updateValueAndValidity({ onlySelf: true }));

    this.form.controls.address.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((address) => {
        const hasAddressValue = Object.values(address).some(
          (value) => value !== null && String(value).trim() !== '',
        );
        const control = this.form.controls.address.controls.address;
        control.setValidators(
          hasAddressValue
            ? [Validators.required, Validators.maxLength(5000)]
            : [Validators.maxLength(5000)],
        );
        control.updateValueAndValidity({ emitEvent: false });
      });

    // The role set belongs to the store, not to the record being edited, so it
    // is fetched once rather than re-fetched whenever the route id changes.
    this.loadRoleOptions();

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.adminId.set(numericRouteId(params.get('id')));
      this.configurePasswordValidators();
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty || this.avatarFile() !== null;
  }

  reload(): void {
    const id = this.adminId();
    if (id === null) {
      this.status.set('ready');
      return;
    }
    this.status.set('loading');
    this.adminsApi
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (admin) => {
          if (!admin) {
            this.status.set('not-found');
            return;
          }
          this.patchAdmin(admin);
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

  seatUnavailable(): boolean {
    return this.form.controls.is_active.value === 1 && !this.initialActive()
      && !!this.access.reason('tenant.staff.activate');
  }

  submit(): void {
    if (this.seatUnavailable()) return;
    this.configurePasswordValidators();
    this.submitState.setFormError(null);
    if (this.avatarError()) {
      this.submitState.setFormError(this.avatarError());
      return;
    }
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const value = this.form.getRawValue() as TenantAdminFormValue;
    const id = this.adminId();
    const request =
      id === null
        ? this.adminsApi.create(
            toTenantAdminCreatePayload(value, this.avatarFile()),
            formWriteOptions(),
          )
        : this.adminsApi.update(
            id,
            toTenantAdminUpdatePayload(value, this.avatarFile()),
            formWriteOptions(),
          );
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.access.refresh();
        this.submitState.finish();
        this.form.markAsPristine();
        this.avatarFile.set(null);
        this.toast.success(id === null ? 'tenantAdmins.form.created' : 'tenantAdmins.form.updated');
        void this.router.navigate(['/tenant-admins']);
      },
      error: (error: ApiError) => {
        const reason = planErrorKey(error);
        if (reason) {
          this.submitState.finish();
          this.submitState.setFormError(reason);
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

  onAvatarFile(file: File | null): void {
    if (!file) {
      this.avatarFile.set(null);
      this.avatarError.set(null);
      return;
    }
    const error = validateTenantAdminAvatar(file);
    this.avatarError.set(error);
    this.avatarFile.set(error ? null : file);
  }

  onAvatarValidation(error: string | null): void {
    this.avatarError.set(error);
    if (error) this.avatarFile.set(null);
  }

  controlError(controlName: Exclude<keyof typeof this.form.controls, 'address'>): string | null {
    return fieldError(this.form.controls[controlName]);
  }

  addressError(controlName: keyof typeof this.form.controls.address.controls): string | null {
    return fieldError(this.form.controls.address.controls[controlName]);
  }

  backToList(): void {
    void this.router.navigate(['/tenant-admins']);
  }

  private loadRoleOptions(): void {
    this.roleOptionsSubscription?.unsubscribe();
    this.roleOptions.set([]);
    this.roleAvailability.set('loading');
    this.roleOptionsSubscription = this.rolesApi
      .listAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (roles) => {
          const options = (roles ?? []).map((role) => ({ id: role.id, name: role.name }));
          this.roleOptions.set(options);
          this.roleAvailability.set(options.length > 0 ? 'available' : 'empty');
        },
        error: () => this.roleAvailability.set('error'),
      });
  }

  private configurePasswordValidators(): void {
    const confirmation = this.form.controls.password_confirmation;
    if (this.isCreate()) {
      this.form.controls.password.setValidators(adminPasswordValidators('password_confirmation'));
      confirmation.setValidators(adminPasswordConfirmationValidators());
    } else {
      const changesPassword = Boolean(
        this.form.controls.password.value.trim() || confirmation.value.trim(),
      );
      this.form.controls.password.setValidators(
        changesPassword ? adminPasswordValidators('password_confirmation') : [],
      );
      confirmation.setValidators(changesPassword ? adminPasswordConfirmationValidators() : []);
    }
    this.form.controls.password.updateValueAndValidity({ emitEvent: false });
    confirmation.updateValueAndValidity({ emitEvent: false });
  }

  private patchAdmin(admin: TenantAdmin): void {
    this.initialActive.set(admin.is_active === 1);
    this.selected_role_id.set(
      admin.role?.id != null && admin.role?.name
        ? { id: admin.role?.id!, name: admin.role?.name! }
        : null,
    );
    this.patching = true;
    this.form.reset({
      role_id: admin.role_id,
      name: admin.name,
      email: admin.email,
      phone: admin.phone,
      username: admin.username ?? '',
      birth_date: admin.birth_date ?? '',
      password: '',
      password_confirmation: '',
      is_active: admin.is_active,
      blocked: admin.blocked,
      address: {
        type: admin.address?.type ?? null,
        phone: admin.address?.phone ?? '',
        address: admin.address?.address ?? '',
        postal_code: admin.address?.postal_code ?? '',
        country_id: admin.address?.country_id ?? null,
        state_id: admin.address?.state_id ?? null,
        city_id: admin.address?.city_id ?? null,
      },
    });
    this.patching = false;
    this.currentImageUrl.set(admin.image_url);
    this.avatarFile.set(null);
    this.avatarError.set(null);
    this.configurePasswordValidators();
    this.form.markAsPristine();
  }
}

function roleDropdownPage(
  options: readonly DropdownOption[],
  query: { search?: string; per_page: number },
) {
  const search = query.search?.trim().toLocaleLowerCase();
  const matches = search
    ? options.filter((option) => option.name.toLocaleLowerCase().includes(search))
    : options;
  const items = matches.slice(0, query.per_page);
  return {
    items,
    pagination: {
      total: matches.length,
      per_page: query.per_page,
      current_page: 1,
      last_page: Math.max(1, Math.ceil(matches.length / query.per_page)),
      from: items.length > 0 ? 1 : null,
      to: items.length > 0 ? items.length : null,
    },
  };
}

function optionalTenantAdminTextValidator(min: number, max: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '').trim();
    if (!value) return null;
    if (value.length < min)
      return { minlength: { requiredLength: min, actualLength: value.length } };
    if (value.length > max)
      return { maxlength: { requiredLength: max, actualLength: value.length } };
    return null;
  };
}
