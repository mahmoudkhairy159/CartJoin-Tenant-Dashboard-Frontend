import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe } from '@ngx-translate/core';

import { AuthService } from '@core/auth/auth.service';
import { SessionStore } from '@core/auth/session.store';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { OwnershipTransfer, OwnershipTransferApi } from '@features/my-store/services/ownership-transfer-api.service';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { PasswordFieldComponent } from '@shared/components/password-field/password-field.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';

@Component({
  selector: 'app-ownership-transfer-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LocalDateTimePipe, MatButtonModule, MatCardModule, PasswordFieldComponent,
    ReactiveFormsModule, TranslatePipe],
  template: `
    @if (transfer(); as pending) {
      <mat-card class="mb-25 tagus-card">
        <mat-card-header><h2>{{ 'myStore.owners.transferPending' | translate }}</h2></mat-card-header>
        <mat-card-content>
          <p>{{ 'myStore.owners.transferReason' | translate }} <bdi>{{ pending.reason }}</bdi></p>
          <p>{{ 'myStore.owners.transferExpiry' | translate }} {{ pending.expires_at | localDateTime }}</p>
          @if (session.tenantAdmin()?.id === pending.target_admin_id) {
            <form [formGroup]="form" (ngSubmit)="accept(pending.id)" [attr.aria-busy]="busy()">
              @if (error(); as message) { <p role="alert">{{ message | translate }}</p> }
              <app-password-field formControlName="current_password" [label]="'myStore.owners.currentPassword' | translate"
                autocomplete="current-password" [error]="passwordError()" [required]="true" appearance="fill" />
              <button mat-flat-button type="submit" [disabled]="busy() || form.invalid">{{ 'myStore.owners.transferAccept' | translate }}</button>
            </form>
          } @else if (session.tenantAdmin()?.id === pending.requested_by_id) {
            <button mat-button type="button" (click)="cancel(pending.id)">{{ 'myStore.owners.transferCancel' | translate }}</button>
          }
        </mat-card-content>
      </mat-card>
    }
  `,
})
export class OwnershipTransferCardComponent {
  readonly session = inject(SessionStore);
  private readonly auth = inject(AuthService);
  private readonly api = inject(OwnershipTransferApi);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();
  private readonly confirm = createConfirmAction();
  readonly transfer = signal<OwnershipTransfer | null>(null);
  readonly form = inject(NonNullableFormBuilder).group({ current_password: ['', Validators.required] });
  readonly busy = this.submitState.busy;
  readonly error = this.submitState.formError;

  constructor() {
    this.api.pending().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (pending) => this.transfer.set(pending ?? null),
      error: () => this.transfer.set(null),
    });
  }

  passwordError(): string | null {
    return fieldError(this.form.controls.current_password);
  }

  accept(id: number): void {
    if (!this.submitState.begin(this.form)) return;
    this.api.accept(id, this.form.controls.current_password.value).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.form.reset();
        this.submitState.finish();
        this.transfer.set(null);
        this.toast.success('myStore.owners.transferAccepted');
        this.auth.getInfo().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => undefined });
      },
      error: (failure: ApiError) => this.submitState.fail(failure, { form: this.form }),
    });
  }

  cancel(id: number): void {
    this.confirm.run(
      { title: 'myStore.owners.transferCancel', body: 'myStore.owners.transferCancelPrompt', destructive: true },
      () => this.api.cancel(id),
      { success: 'myStore.owners.transferCancelled', onSuccess: () => this.transfer.set(null) },
    );
  }
}
