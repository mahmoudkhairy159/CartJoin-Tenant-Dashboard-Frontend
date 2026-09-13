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
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { User } from '@domain/models/user.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AvatarFieldComponent } from '@shared/components/avatar-field/avatar-field.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { PasswordFieldComponent } from '@shared/components/password-field/password-field.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { positiveIntegerQueryValue } from '@shared/utils/list-query';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import {
  adminPasswordConfirmationValidators,
  adminPasswordValidators,
  adminPhoneValidators,
} from '@shared/validators/admin-auth.validators';
import {
  USER_AVATAR_EXTENSIONS,
  USER_AVATAR_TYPES,
  optionalUserEmailValidators,
  optionalUserNameValidators,
  optionalUserUsernameValidators,
  requiredUserNameValidators,
  validateUserAvatar,
} from '@shared/validators/user.validators';
import { UsersApiService } from '../../services/users-api.service';
import { UserFormValue, toUserCreatePayload, toUserUpdatePayload } from './user-form-payload';
import { AlertComponent } from '@shared/components/alert/alert.component';

@Component({
  selector: 'app-user-form',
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
    MatSelectModule,
    AvatarFieldComponent,
    PasswordFieldComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
  ],
  templateUrl: './user-form.component.html',
  styleUrl: './user-form.component.scss',
})
export class UserFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly usersApi = inject(UsersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly submitState = createAsyncFormSubmit();

  readonly validateAvatar = validateUserAvatar;
  /** jpg/jpeg/png/gif — the users' image rules accept gif and reject svg. */
  readonly avatarAccept = [...USER_AVATAR_TYPES, ...USER_AVATAR_EXTENSIONS].join(',');
  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly userId = signal<number | null>(null);
  readonly currentImageUrl = signal<string | null>(null);
  readonly avatarFile = signal<File | null>(null);
  readonly avatarError = signal<string | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly isCreate = computed(() => this.userId() === null);
  readonly titleKey = computed(() =>
    this.isCreate() ? 'users.form.createTitle' : 'users.form.editTitle',
  );
  readonly submitLabelKey = computed(() =>
    this.isCreate() ? 'users.actions.save' : 'users.actions.update',
  );
  readonly passwordLabelKey = computed(() =>
    this.isCreate() ? 'users.form.fields.password' : 'users.form.fields.newPassword',
  );
  readonly nameMinLengthErrorKey = computed(() =>
    this.isCreate()
      ? 'users.form.errors.nameMinLengthCreate'
      : 'users.form.errors.nameMinLengthUpdate',
  );

  readonly form = this.fb.group({
    // No `tenant_id`: the customer belongs to the acting store, which the
    // backend stamps itself during `prepareForValidation()`.
    name: ['', requiredUserNameValidators()],
    username: ['', optionalUserUsernameValidators()],
    email: ['', optionalUserEmailValidators()],
    phone: ['', adminPhoneValidators()],
    password: ['', adminPasswordValidators('password_confirmation')],
    password_confirmation: ['', adminPasswordConfirmationValidators()],
    is_active: this.fb.control<0 | 1>(1, { validators: [Validators.required] }),
    blocked: this.fb.control<0 | 1>(0, { validators: [Validators.required] }),
  });

  constructor() {
    this.form.controls.password_confirmation.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.form.controls.password.updateValueAndValidity({ onlySelf: true }));

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.userId.set(id);
      this.configureModeValidators();
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty || this.avatarFile() !== null;
  }

  reload(): void {
    const id = this.userId();
    if (id === null) {
      this.status.set('ready');
      return;
    }
    this.status.set('loading');
    this.usersApi
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (user) => {
          if (!user) {
            this.status.set('not-found');
            return;
          }
          this.patchUser(user);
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
    this.configureModeValidators();
    this.submitState.setFormError(null);
    if (this.avatarError()) {
      this.submitState.setFormError(this.avatarError());
      return;
    }
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const value = this.form.getRawValue() as UserFormValue;
    const id = this.userId();
    const request =
      id === null
        ? this.usersApi.create(toUserCreatePayload(value, this.avatarFile()), formWriteOptions())
        : this.usersApi.update(
            id,
            toUserUpdatePayload(value, this.avatarFile()),
            formWriteOptions(),
          );
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.avatarFile.set(null);
        this.toast.success(id === null ? 'users.form.created' : 'users.form.updated');
        void this.router.navigate(['/users']);
      },
      error: (error: ApiError) => {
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
    const error = validateUserAvatar(file);
    this.avatarError.set(error);
    this.avatarFile.set(error ? null : file);
  }

  onAvatarValidation(error: string | null): void {
    this.avatarError.set(error);
    if (error) {
      this.avatarFile.set(null);
    }
  }

  controlError(controlName: keyof typeof this.form.controls): string | null {
    return fieldError(this.form.controls[controlName], {
      minlength: controlName === 'name' ? this.nameMinLengthErrorKey() : undefined,
    });
  }

  backToList(): void {
    void this.router.navigate(['/users']);
  }

  /**
   * Swaps the two mode-dependent rules: name becomes optional 3–255 on edit,
   * the password pair only validates when the operator typed something, and
   * `username` turns read-only — `UpdateUserRequest` has no rule for it, so
   * the server would silently drop any edit anyway.
   */
  private configureModeValidators(): void {
    const username = this.form.controls.username;
    if (this.isCreate()) {
      username.enable({ emitEvent: false });
    } else {
      username.disable({ emitEvent: false });
    }

    const name = this.form.controls.name;
    name.setValidators(
      this.isCreate() ? requiredUserNameValidators() : optionalUserNameValidators(),
    );
    name.updateValueAndValidity({ emitEvent: false });

    const password = this.form.controls.password;
    const confirmation = this.form.controls.password_confirmation;
    if (this.isCreate()) {
      password.setValidators(adminPasswordValidators('password_confirmation'));
      confirmation.setValidators(adminPasswordConfirmationValidators());
    } else {
      const changesPassword = Boolean(password.value.trim() || confirmation.value.trim());
      password.setValidators(
        changesPassword ? adminPasswordValidators('password_confirmation') : [],
      );
      confirmation.setValidators(changesPassword ? adminPasswordConfirmationValidators() : []);
    }
    password.updateValueAndValidity({ emitEvent: false });
    confirmation.updateValueAndValidity({ emitEvent: false });
  }

  private patchUser(user: User): void {
    this.form.reset({
      name: user.name,
      username: user.username ?? '',
      email: user.email ?? '',
      phone: user.phone,
      password: '',
      password_confirmation: '',
      is_active: user.is_active,
      blocked: user.blocked,
    });
    this.currentImageUrl.set(user.image_url);
    this.avatarFile.set(null);
    this.avatarError.set(null);
    this.configureModeValidators();
    this.form.markAsPristine();
  }
}
