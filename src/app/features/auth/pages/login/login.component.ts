import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { AuthService } from '@core/auth/auth.service';
import { workspaceSelection } from '@core/auth/workspace-auth-context';
import { PermissionService } from '@core/authorization/permission.service';
import { ApiError } from '@core/models/api-error.model';
import { TenantAdmin } from '@domain/models/tenant-admin.model';
import { AuthAlertComponent } from '@features/auth/components/auth-alert/auth-alert.component';
import { AuthSubmitButtonComponent } from '@features/auth/components/auth-submit-button/auth-submit-button.component';
import { AuthCardComponent } from '@shared/components/auth-card/auth-card.component';
import { PasswordFieldComponent } from '@shared/components/password-field/password-field.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import {
  loginIdentityValidators,
  loginPasswordValidators,
} from '@shared/validators/admin-auth.validators';

@Component({
  selector: 'app-login',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    MatFormFieldModule,
    MatInputModule,
    AuthCardComponent,
    AuthAlertComponent,
    AuthSubmitButtonComponent,
    PasswordFieldComponent,
  ],
  templateUrl: './login.component.html',
})
export class LoginComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthService);
  private readonly permissions = inject(PermissionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly workspace = workspaceSelection(this.route.snapshot.queryParamMap);
  readonly form = this.fb.group({
    workspace: [this.workspace.initialCode, this.workspace.validators],
    identity: ['', loginIdentityValidators()],
    password: ['', loginPasswordValidators()],
  });
  readonly attemptWarning = signal(false);
  readonly resetDone = signal(false);
  readonly formError = this.submitState.formError;
  readonly busy = this.submitState.busy;
  readonly cooldownRemaining = this.submitState.cooldownRemaining;

  constructor() {
    this.resetDone.set(this.route.snapshot.queryParamMap.get('reset') === 'done');
  }

  submit(): void {
    this.attemptWarning.set(false);
    this.resetDone.set(false);

    if (!this.submitState.begin(this.form)) {
      if (this.form.invalid) {
        focusFirstInvalidControl(this.form, this.host.nativeElement);
      }
      return;
    }

    const { workspace, identity, password } = this.form.getRawValue();
    this.auth
      .login({ identity, password }, workspace)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (admin) => {
          this.submitState.finish();
          void this.router.navigateByUrl(this.returnUrl(admin));
        },
        error: (error: ApiError) => {
          this.presentError(error);
        },
      });
  }

  fieldError(field: 'workspace' | 'identity' | 'password'): string | null {
    return fieldError(this.form.controls[field], { pattern: 'auth.workspaceFormat' });
  }

  private presentError(error: ApiError): void {
    if (error.statusCode === 401) {
      this.attemptWarning.set(true);
    }

    this.submitState.fail(error, {
      form: this.form,
      throttledMessage: 'auth.login.errors.throttled',
      statusMessages: {
        400: 'auth.login.errors.blocked',
        401: 'auth.login.errors.invalid',
        403: 'auth.login.errors.inactive',
        404: this.workspace.required ? 'auth.workspaceUnavailable' : 'auth.dedicatedWorkspaceUnavailable',
      },
    });
  }

  /**
   * Only same-origin, single-slash paths are honoured. `//host` and
   * `/\host` are protocol-relative and would be an open redirect.
   */
  private returnUrl(admin: TenantAdmin): string {
    if (admin?.branch_access_restricted) {
      const destinations = [
        { permission: 'tenant-branches.show', url: '/tenant-branches' },
        { permission: 'orders.show', url: '/orders' },
        { permission: 'inventory.balances.show', url: '/inventory/balances' },
        { permission: 'reports.show', url: '/reports/branch-operations' },
      ] as const;
      return destinations.find(({ permission }) => this.permissions.has(admin.role, permission))?.url ?? '/profile';
    }
    const value = this.route.snapshot.queryParamMap.get('returnUrl');
    if (!value || !value.startsWith('/') || /^\/[/\\]/.test(value)) {
      return '/dashboard';
    }

    return value;
  }
}
