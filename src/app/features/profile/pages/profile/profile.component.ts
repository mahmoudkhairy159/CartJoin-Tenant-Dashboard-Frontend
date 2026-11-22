import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { SettingsTabsComponent } from '@features/profile/components/settings-tabs.component';
import { OwnershipTransferCardComponent } from '@features/profile/components/ownership-transfer-card.component';
import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { AvatarFieldComponent } from '@shared/components/avatar-field/avatar-field.component';
import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { dateBeforeTodayMax } from '@shared/utils/picker-value';
import {
  TypeToConfirmDialogComponent,
  TypeToConfirmDialogData,
} from '@shared/components/type-to-confirm-dialog/type-to-confirm-dialog.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import {
  adminEmailValidators,
  adminNameValidators,
  adminPhoneValidators,
  adminUsernameValidators,
  optionalAdminBirthDateValidators,
} from '@shared/validators/admin-auth.validators';

type ProfileField = 'name' | 'username' | 'email' | 'phone' | 'birth_date';

@Component({
  selector: 'app-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    ActionButtonComponent,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    SettingsTabsComponent,
    AvatarFieldComponent,
    DateFieldComponent,
    OwnershipTransferCardComponent,
  ],
  template: `
    @if (hasUnrestrictedBranchAccess()) {
      <app-ownership-transfer-card />
    }
    <mat-card class="mb-25 tagus-card">
      <mat-card-header class="border-bottom">
        <h5 class="mb-0">{{ 'profile.settings' | translate }}</h5>
      </mat-card-header>

      <mat-card-content>
        <app-settings-tabs />

        <form autocomplete="off" [formGroup]="form" (ngSubmit)="submit()">
          <h5 class="fw-medium mb-8">{{ 'profile.title' | translate }}</h5>
          <p class="muted-color">{{ 'profile.copy' | translate }}</p>

          @if (formError(); as summary) {
            <div class="alert alert-danger" role="alert">
              <i class="ri-error-warning-line" aria-hidden="true"></i>
              {{ summary | translate }}
            </div>
          }

          <div class="row mt-20">
            <div class="col-lg-6 col-md-6 col-sm-6">
              <div class="tagus-form-group">
                <label class="d-block mb-12 fw-medium gray-color" for="profile-name">
                  {{ 'profile.fields.name' | translate }} <span>*</span>
                </label>
                <mat-form-field appearance="fill">
                  <i class="ri-user-3-line" aria-hidden="true"></i>

                  <input id="profile-name" matInput formControlName="name" autocomplete="off" />
                  @if (fieldError('name'); as error) {
                    <mat-error>{{ error | translate }}</mat-error>
                  }
                </mat-form-field>
              </div>
            </div>

            <div class="col-lg-6 col-md-6 col-sm-6">
              <div class="tagus-form-group">
                <label class="d-block mb-12 fw-medium gray-color" for="profile-username">
                  {{ 'profile.fields.username' | translate }} <span>*</span>
                </label>
                <mat-form-field appearance="fill">
                  <i class="ri-at-line" aria-hidden="true"></i>

                  <input
                    id="profile-username"
                    matInput
                    formControlName="username"
                    autocomplete="off"
                  />
                  @if (fieldError('username'); as error) {
                    <mat-error>{{ error | translate }}</mat-error>
                  }
                </mat-form-field>
              </div>
            </div>

            <div class="col-lg-6 col-md-6 col-sm-6">
              <div class="tagus-form-group">
                <label class="d-block mb-12 fw-medium gray-color" for="profile-email">
                  {{ 'profile.fields.email' | translate }} <span>*</span>
                </label>
                <mat-form-field appearance="fill">
                  <i class="ri-mail-line" aria-hidden="true"></i>

                  <input
                    id="profile-email"
                    matInput
                    type="email"
                    formControlName="email"
                    autocomplete="off"
                  />
                  @if (fieldError('email'); as error) {
                    <mat-error>{{ error | translate }}</mat-error>
                  }
                </mat-form-field>
              </div>
            </div>

            <div class="col-lg-6 col-md-6 col-sm-6">
              <div class="tagus-form-group">
                <label class="d-block mb-12 fw-medium gray-color" for="profile-phone">
                  {{ 'profile.fields.phone' | translate }} <span>*</span>
                </label>
                <mat-form-field appearance="fill">
                  <i class="ri-phone-line" aria-hidden="true"></i>

                  <input id="profile-phone" matInput formControlName="phone" autocomplete="off" />
                  @if (fieldError('phone'); as error) {
                    <mat-error>{{ error | translate }}</mat-error>
                  }
                </mat-form-field>
              </div>
            </div>

            <div class="col-lg-6 col-md-6 col-sm-6">
              <app-date-field
                formControlName="birth_date"
                inputId="profile-birth-date"
                icon="ri-cake-2-line"
                startView="multi-year"
                [label]="'profile.fields.birthDate' | translate"
                [placeholder]="'profile.placeholders.birthDate' | translate"
                [max]="birthDateMax"
                [error]="fieldError('birth_date')"
              />
            </div>
          </div>

          <h5 class="fw-medium mb-8 mt-25">{{ 'profile.avatar.title' | translate }}</h5>
          <p class="muted-color">{{ 'profile.avatar.copy' | translate }}</p>

          <app-avatar-field
            [currentImageUrl]="currentImageUrl()"
            [displayName]="displayName()"
            [disabled]="busy()"
            (fileChange)="onAvatarChange($event)"
            (validationChange)="avatarError.set($event)"
          />

          <div class="d-flex flex-wrap align-items-center mt-25">
            <app-action-button variant="primary" type="submit" [disabled]="busy()">
              {{ 'profile.actions.save' | translate }}
            </app-action-button>
            <button
              mat-stroked-button
              color="warn"
              type="button"
              class="ms-15"
              (click)="closeAccount()"
            >
              {{ 'profile.actions.closeAccount' | translate }}
            </button>
          </div>
        </form>
      </mat-card-content>
    </mat-card>
  `,
  /* Structure ported from Tagus pages/account/account.component.html — the
     card, nav pills and .row/.col-lg-* form grid all style themselves through
     the global Tagus layer. Tagus ships no destructive secondary action, so
     the close-account button keeps Material's warn stroked variant; spacing
     between the actions comes from the ported `.ms-15` utility. */
})
export class ProfileComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly profileApi = inject(ProfileApiService);
  private readonly session = inject(SessionStore);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();
  private selectedAvatar: File | null = null;

  readonly avatarError = signal<string | null>(null);
  readonly birthDateMax = dateBeforeTodayMax();
  readonly formError = this.submitState.formError;
  readonly busy = this.submitState.busy;
  readonly currentImageUrl = computed(() => this.session.tenantAdmin()?.image_url ?? null);
  readonly displayName = computed(() => this.session.tenantAdmin()?.name ?? '');
  readonly hasUnrestrictedBranchAccess = computed(() => {
    const admin = this.session.tenantAdmin();
    return admin !== null && !admin.branch_access_restricted;
  });
  readonly form = this.fb.group({
    name: ['', adminNameValidators()],
    username: ['', adminUsernameValidators()],
    email: ['', adminEmailValidators()],
    phone: ['', adminPhoneValidators()],
    birth_date: ['', optionalAdminBirthDateValidators()],
  });

  constructor() {
    // Reacts to the store instead of reading it once: the identity can arrive
    // after construction (cold start still restoring, or a refresh elsewhere),
    // and a one-shot read leaves the form permanently blank when it does.
    effect(() => {
      const admin = this.session.tenantAdmin();
      if (!admin) {
        return;
      }

      untracked(() => {
        if (this.form.dirty) {
          return;
        }

        this.form.patchValue({
          name: admin.name,
          username: admin.username ?? '',
          email: admin.email,
          phone: admin.phone,
          birth_date: admin.birth_date ?? '',
        });
        this.form.markAsPristine();
      });
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  submit(): void {
    if (this.avatarError()) {
      this.form.markAllAsTouched();
      return;
    }

    if (!this.submitState.begin(this.form)) {
      return;
    }

    const raw = this.form.getRawValue();
    this.profileApi
      .updateProfile({
        ...raw,
        birth_date: raw.birth_date || null,
        ...(this.selectedAvatar ? { image: this.selectedAvatar } : {}),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (admin) => {
          this.submitState.finish();
          if (admin) {
            this.session.setTenantAdmin(admin);
          }
          this.selectedAvatar = null;
          this.form.markAsPristine();
          this.toast.success(this.i18n.instant('profile.saved'));
        },
        error: (error: ApiError) => {
          this.mapError(error);
        },
      });
  }

  onAvatarChange(file: File | null): void {
    this.selectedAvatar = file;
    if (file) {
      this.form.markAsDirty();
    }
  }

  fieldError(field: ProfileField): string | null {
    return fieldError(this.form.controls[field]);
  }

  closeAccount(): void {
    const username = this.session.tenantAdmin()?.username;
    if (!username) {
      return;
    }

    this.dialog
      .open<TypeToConfirmDialogComponent, TypeToConfirmDialogData, boolean>(
        TypeToConfirmDialogComponent,
        {
          data: {
            title: 'profile.closure.title',
            prompt: 'profile.closure.prompt',
            expectedValue: username,
            confirmLabel: 'profile.actions.closeAccount',
          },
        },
      )
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (confirmed) {
          this.profileApi.closeAccount().subscribe({
            error: (error: ApiError) => this.submitState.setFormError(error.message),
          });
        }
      });
  }

  private mapError(error: ApiError): void {
    this.submitState.fail(error, {
      form: this.form,
      defaultMessage: 'errors.generic',
    });
  }
}
