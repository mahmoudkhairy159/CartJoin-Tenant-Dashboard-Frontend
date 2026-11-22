import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { PasswordRecoveryStore } from '@core/auth/password-recovery.store';
import { ApiError } from '@core/models/api-error.model';
import { AuthApiService } from '@features/auth/services/auth-api.service';
import { AuthAlertComponent } from '@features/auth/components/auth-alert/auth-alert.component';
import { AuthSubmitButtonComponent } from '@features/auth/components/auth-submit-button/auth-submit-button.component';
import { AuthCardComponent } from '@shared/components/auth-card/auth-card.component';
import { PasswordFieldComponent } from '@shared/components/password-field/password-field.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import {
  adminPasswordConfirmationValidators,
  adminPasswordValidators,
} from '@shared/validators/admin-auth.validators';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    AuthCardComponent,
    AuthAlertComponent,
    AuthSubmitButtonComponent,
    PasswordFieldComponent,
  ],
  templateUrl: './reset-password.component.html',
  styleUrl: './reset-password.component.scss',
})
export class ResetPasswordComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(AuthApiService);
  private readonly recovery = inject(PasswordRecoveryStore);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly error = this.submitState.formError;
  readonly busy = this.submitState.busy;
  readonly cooldownRemaining = this.submitState.cooldownRemaining;
  readonly codeRejected = signal(false);
  readonly form = this.fb.group({
    password: ['', adminPasswordValidators('password_confirmation')],
    password_confirmation: ['', adminPasswordConfirmationValidators()],
  });

  submit(): void {
    this.codeRejected.set(false);
    this.form.controls.password.updateValueAndValidity();
    const email = this.recovery.email();
    const code = this.recovery.code();
    if (!email || !code) {
      this.form.markAllAsTouched();
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    if (!this.submitState.begin(this.form)) {
      if (this.form.invalid) {
        focusFirstInvalidControl(this.form, this.host.nativeElement);
      }
      return;
    }

    const workspace = this.recovery.workspace();
    this.api
      .resetPassword({
        email,
        code,
        ...this.form.getRawValue(),
      }, workspace)
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.recovery.clear();
          void this.router.navigate(['/auth/login'], {
            queryParams: { reset: 'done', ...(workspace ? { workspace } : {}) },
          });
        },
        error: (failure: ApiError) => this.present(failure),
      });
  }

  restart(): void {
    const workspace = this.recovery.workspace();
    this.recovery.clear();
    void this.router.navigate(['/auth/forgot-password'], { queryParams: { workspace: workspace || null } });
  }

  private present(failure: ApiError): void {
    // 400 means the code expired or was already consumed — the administrator
    // cannot recover by retyping a password, so offer a restart instead.
    if (failure.statusCode === 400) {
      this.submitState.finish();
      this.codeRejected.set(true);
      this.submitState.setFormError('auth.recovery.reset.codeRejected');
      return;
    }

    this.submitState.fail(failure, {
      form: this.form,
      validationSummary: 'auth.recovery.reset.policyRejected',
      throttledMessage: 'auth.recovery.throttled',
      defaultMessage: 'errors.generic',
    });
  }

  fieldError(field: 'password' | 'password_confirmation'): string | null {
    return fieldError(this.form.controls[field], {
      passwordPolicy: 'auth.recovery.reset.policyRejected',
    });
  }
}
