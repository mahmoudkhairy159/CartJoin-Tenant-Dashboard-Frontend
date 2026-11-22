import { ChangeDetectionStrategy, Component, ElementRef, computed, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { PasswordRecoveryStore } from '@core/auth/password-recovery.store';
import { ApiError } from '@core/models/api-error.model';
import { AuthApiService } from '@features/auth/services/auth-api.service';
import {
  AuthAlertComponent,
  AuthAlertTone,
} from '@features/auth/components/auth-alert/auth-alert.component';
import { AuthSubmitButtonComponent } from '@features/auth/components/auth-submit-button/auth-submit-button.component';
import { AuthCardComponent } from '@shared/components/auth-card/auth-card.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { recoveryCodeValidators } from '@shared/validators/admin-auth.validators';

/** Seconds the resend button waits after a successful resend. */
const RESEND_COOLDOWN_SECONDS = 60;

@Component({
  selector: 'app-verify-code',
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
  ],
  templateUrl: './verify-code.component.html',
  styleUrl: './verify-code.component.scss',
})
export class VerifyCodeComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(AuthApiService);
  private readonly recovery = inject(PasswordRecoveryStore);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);

  private readonly submitState = createAsyncFormSubmit();

  readonly message = this.submitState.formError;
  readonly busy = this.submitState.busy;
  readonly cooldownRemaining = this.submitState.cooldownRemaining;
  readonly form = this.fb.group({
    code: ['', recoveryCodeValidators()],
  });

  /** The banner is success-toned only for the resend confirmation. */
  readonly alertTone = computed<AuthAlertTone>(() =>
    this.message() === 'auth.recovery.verify.resent' ? 'success' : 'danger',
  );

  submit(): void {
    const email = this.recovery.email();
    if (!email) {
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

    const code = this.form.getRawValue().code;
    this.api.verifyOtpCode({ email, code }, this.recovery.workspace()).subscribe({
      next: () => {
        this.submitState.finish();
        this.recovery.verify(code);
        void this.router.navigate(['/auth/reset-password']);
      },
      error: (failure: ApiError) => {
        this.present(failure, 'auth.recovery.verify.invalid');
      },
    });
  }

  resend(): void {
    const email = this.recovery.email();
    if (!email || !this.submitState.beginRequest()) {
      return;
    }

    this.api.resendOtpCode({ email }, this.recovery.workspace()).subscribe({
      next: () => {
        this.submitState.finish();
        this.submitState.setFormError('auth.recovery.verify.resent');
        // Hold the button for the same window a 429 would impose, so the
        // countdown appears after a *successful* resend too rather than
        // inviting a second request the server is about to throttle.
        this.submitState.startCooldown(RESEND_COOLDOWN_SECONDS);
      },
      error: (failure: ApiError) => this.present(failure, 'errors.generic'),
    });
  }

  private present(failure: ApiError, fallback: string): void {
    // 400 covers both a wrong code and an unknown email — deliberately
    // indistinguishable, so the copy must not hint at either (FR-020).
    this.submitState.fail(failure, {
      form: this.form,
      throttledMessage: 'auth.recovery.throttled',
      statusMessages: {
        400: 'auth.recovery.verify.invalid',
      },
      // Resend validates `exists:admins,email`; its 422 body would otherwise
      // surface a message that confirms whether the account exists (FR-020).
      validationSummary: 'auth.recovery.verify.invalid',
      defaultMessage: fallback,
    });
  }

  fieldError(): string | null {
    return fieldError(this.form.controls.code, {
      pattern: 'auth.recovery.verify.codeFormat',
    });
  }
}
