import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { WORKSPACE_CODE_PATTERN } from '@core/auth/workspace-auth-context';
import { ApiError } from '@core/models/api-error.model';
import { AuthAlertComponent } from '@features/auth/components/auth-alert/auth-alert.component';
import { AuthSubmitButtonComponent } from '@features/auth/components/auth-submit-button/auth-submit-button.component';
import { AuthApiService } from '@features/auth/services/auth-api.service';
import { AuthCardComponent } from '@shared/components/auth-card/auth-card.component';
import { PasswordFieldComponent } from '@shared/components/password-field/password-field.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { adminPasswordConfirmationValidators, adminPasswordValidators } from '@shared/validators/admin-auth.validators';

@Component({
  selector: 'app-accept-invitation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AuthCardComponent, AuthAlertComponent, AuthSubmitButtonComponent, PasswordFieldComponent,
    ReactiveFormsModule, RouterLink, TranslatePipe],
  template: `
    <app-auth-card [title]="'auth.invitation.title' | translate" [subtitle]="'auth.invitation.subtitle' | translate">
      @if (accepted()) {
        <app-auth-alert tone="success" message="auth.invitation.accepted" />
        <a [routerLink]="session.isAuthenticated() ? '/auth/logout' : '/auth/login'"
          [queryParams]="{ workspace }">
          {{ (session.isAuthenticated() ? 'auth.invitation.signOut' : 'auth.backToLogin') | translate }}
        </a>
      } @else if (!validLink) {
        <app-auth-alert tone="danger" message="auth.invitation.invalid" />
      } @else {
        <form [formGroup]="form" (ngSubmit)="submit()" [attr.aria-busy]="busy()">
          <app-auth-alert tone="danger" [message]="error()" />
          <app-password-field formControlName="password" [label]="'auth.recovery.reset.password' | translate"
            [error]="passwordError('password')" [confirmation]="form.controls.password_confirmation.value"
            [required]="true" [showPolicy]="true" autocomplete="new-password" appearance="fill" />
          <app-password-field formControlName="password_confirmation" [label]="'auth.recovery.reset.confirmation' | translate"
            [error]="passwordError('password_confirmation')" [required]="true" autocomplete="new-password" appearance="fill" />
          <app-auth-submit-button [label]="'auth.invitation.accept' | translate" [busy]="busy()" />
        </form>
      }
    </app-auth-card>
  `,
})
export class AcceptInvitationComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly api = inject(AuthApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();
  readonly session = inject(SessionStore);
  readonly workspace = this.route.snapshot.queryParamMap.get('workspace') ?? '';
  private token = new URLSearchParams(this.route.snapshot.fragment ?? '').get('token') ?? '';
  readonly validLink = WORKSPACE_CODE_PATTERN.test(this.workspace) && this.token.length > 0;
  readonly accepted = signal(false);
  readonly error = this.submitState.formError;
  readonly busy = this.submitState.busy;
  readonly form = this.fb.group({
    password: ['', adminPasswordValidators('password_confirmation')],
    password_confirmation: ['', adminPasswordConfirmationValidators()],
  });

  constructor() {
    this.location.replaceState('/auth/accept-invitation');
  }

  submit(): void {
    this.form.controls.password.updateValueAndValidity();
    if (!this.validLink || this.accepted() || !this.submitState.begin(this.form)) return;
    this.api.acceptInvitation({ token: this.token, ...this.form.getRawValue() }, this.workspace)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.token = '';
          this.form.reset();
          this.submitState.finish();
          this.accepted.set(true);
        },
        error: (failure: ApiError) => this.submitState.fail(failure, {
          form: this.form,
          validationSummary: 'auth.invitation.invalid',
          statusMessages: { 404: 'auth.invitation.invalid', 409: 'auth.invitation.invalid' },
        }),
      });
  }

  passwordError(field: 'password' | 'password_confirmation'): string | null {
    return fieldError(this.form.controls[field], { passwordPolicy: 'auth.recovery.reset.policyRejected' });
  }
}
