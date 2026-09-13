import { ChangeDetectionStrategy, Component, ElementRef, computed, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

import { ApiError } from '@core/models/api-error.model';
import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { SettingsTabsComponent } from '@features/profile/components/settings-tabs.component';
import { PasswordFieldComponent } from '@shared/components/password-field/password-field.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError, setControlApiError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import {
  adminPasswordConfirmationValidators,
  adminPasswordValidators,
  currentAdminPasswordValidators,
} from '@shared/validators/admin-auth.validators';

@Component({
  selector: 'app-change-password',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    SettingsTabsComponent,
    PasswordFieldComponent,
  ],
  template: `
    <mat-card class="mb-25 tagus-card">
      <mat-card-header class="border-bottom">
        <h5 class="mb-0">{{ 'profile.settings' | translate }}</h5>
      </mat-card-header>

      <mat-card-content>
        <app-settings-tabs />

        <form autocomplete="off" [formGroup]="form" (ngSubmit)="submit()">
          <h5 class="fw-semibold mb-8">{{ 'profile.changePassword.title' | translate }}</h5>

          @if (message(); as summary) {
            <div
              class="alert"
              [class.alert-success]="succeeded()"
              [class.alert-danger]="!succeeded()"
              role="alert"
            >
              <i
                [class]="succeeded() ? 'ri-checkbox-circle-line' : 'ri-error-warning-line'"
                aria-hidden="true"
              ></i>
              {{ summary | translate }}
            </div>
          }

          <div class="row mt-20">
            <div class="col-lg-6 col-md-6 col-sm-6">
              <app-password-field
                formControlName="old_password"
                [label]="'profile.changePassword.current' | translate"
                [hint]="'profile.changePassword.placeholders.current' | translate"
                [error]="oldPasswordError()"
                [required]="true"
                autocomplete="current-password"
                appearance="fill"
              />
            </div>

            <div class="col-lg-6 col-md-6 col-sm-6">
              <app-password-field
                formControlName="password"
                [label]="'profile.changePassword.next' | translate"
                [hint]="'profile.changePassword.placeholders.next' | translate"
                [confirmation]="form.controls.password_confirmation.value"
                [error]="fieldError('password')"
                [showPolicy]="true"
                [required]="true"
                autocomplete="new-password"
                appearance="fill"
              />
            </div>

            <div class="col-lg-12 col-md-12 col-sm-12">
              <app-password-field
                formControlName="password_confirmation"
                [label]="'profile.changePassword.confirmation' | translate"
                [hint]="'profile.changePassword.placeholders.confirmation' | translate"
                [error]="fieldError('password_confirmation')"
                [required]="true"
                autocomplete="new-password"
                appearance="fill"
              />
            </div>
          </div>

          <button
            mat-raised-button
            class="tagus fw-semibold"
            type="submit"
            [disabled]="busy()"
            [attr.aria-busy]="busy()"
          >
            {{
              (busy() ? 'profile.changePassword.submitting' : 'profile.changePassword.submit')
                | translate
            }}
          </button>
        </form>
      </mat-card-content>
    </mat-card>
  `,
  /* Structure ported from Tagus pages/security/security.component.html — the
     settings card, nav pills and the old/new/confirm grid on .row/.col-lg-*
     utilities. No local styles: everything renders through the global Tagus
     layer. */
})
export class ChangePasswordComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly profileApi = inject(ProfileApiService);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly message = this.submitState.formError;
  readonly busy = this.submitState.busy;
  /** The banner doubles as the success notice once the password is changed. */
  readonly succeeded = computed(() => this.message() === 'profile.changePassword.changed');
  readonly form = this.fb.group({
    old_password: ['', currentAdminPasswordValidators()],
    password: ['', adminPasswordValidators('password_confirmation')],
    password_confirmation: ['', adminPasswordConfirmationValidators()],
  });

  hasUnsavedChanges(): boolean {
    return this.form.dirty && !this.succeeded();
  }

  submit(): void {
    this.form.controls.password.updateValueAndValidity();
    if (!this.submitState.begin(this.form)) {
      if (this.form.invalid) {
        focusFirstInvalidControl(this.form, this.host.nativeElement);
      }
      return;
    }

    this.profileApi.changePassword(this.form.getRawValue()).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.reset();
        this.submitState.setFormError('profile.changePassword.changed');
      },
      error: (error: ApiError) => {
        this.present(error);
      },
    });
  }

  private present(error: ApiError): void {
    // 401 here means the *current* password was wrong, not an expired session —
    // the interceptor deliberately leaves this endpoint alone.
    if (error.statusCode === 401) {
      this.submitState.finish();
      setControlApiError(
        this.form.controls.old_password,
        'profile.changePassword.currentIncorrect',
      );
      return;
    }

    this.submitState.fail(error, {
      form: this.form,
      validationSummary: error.message,
      defaultMessage: 'errors.generic',
    });
  }

  oldPasswordError(): string | null {
    return fieldError(this.form.controls.old_password);
  }

  fieldError(field: 'password' | 'password_confirmation'): string | null {
    return fieldError(this.form.controls[field], {
      passwordPolicy: 'auth.recovery.reset.policyRejected',
    });
  }
}
