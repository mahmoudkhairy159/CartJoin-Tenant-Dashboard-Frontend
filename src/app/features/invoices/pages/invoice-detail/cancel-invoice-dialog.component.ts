import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { InvoicesApiService } from '../../services/invoices-api.service';

export interface CancelInvoiceDialogData {
  invoiceId: number;
}

/**
 * Cancelling needs a reason, so it can't be a plain confirm dialog — this is
 * the smallest form that fits, opened from the header next to "Back to
 * invoices" rather than buried in the overview tab.
 */
@Component({
  selector: 'app-cancel-invoice-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
  ],
  template: `
    <div class="create-dialog-box app-dialog">
      <div mat-dialog-title class="title d-flex align-items-center justify-content-space-between">
        <h4 class="mb-0">{{ 'invoices.actions.cancel' | translate }}</h4>
        <button
          type="button"
          class="close-btn bg-transparent p-0 border-none"
          [attr.aria-label]="'dialog.close' | translate"
          (click)="close()"
        >
          <i class="ri-close-fill" aria-hidden="true"></i>
        </button>
      </div>

      <div mat-dialog-content>
        <form [formGroup]="form" (ngSubmit)="submit()">
          <div class="tagus-form-group">
            <label class="d-block mb-12 fw-medium gray-color" for="invoice-cancel-reason">
              {{ 'invoices.cancel.reason' | translate }}
            </label>
            <textarea
              id="invoice-cancel-reason"
              class="input-control"
              rows="3"
              dir="auto"
              maxlength="1000"
              formControlName="reason"
              data-testid="invoice-cancel-reason"
            ></textarea>
          </div>

          @if (error(); as message) {
            <p class="app-field-error" role="alert" data-testid="invoice-cancel-error">
              {{ message | translate }}
            </p>
          }
        </form>
      </div>

      <mat-dialog-actions align="end">
        <button
          mat-flat-button
          class="action-button app-pressable action-button--secondary small gray"
          type="button"
          (click)="close()"
        >
          {{ 'actions.cancel' | translate }}
        </button>
        <button
          mat-flat-button
          class="action-button app-pressable action-button--primary small tagus"
          type="button"
          data-testid="invoice-cancel-confirm"
          [disabled]="submitting()"
          (click)="submit()"
        >
          <i class="ri-close-circle-line" aria-hidden="true"></i>
          {{ 'invoices.actions.cancel' | translate }}
        </button>
      </mat-dialog-actions>
    </div>
  `,
  styles: `
    .app-field-error {
      margin: 8px 0 0;
      color: var(--dangerColor);
      font-size: var(--cj-text-sm);
    }
  `,
})
export class CancelInvoiceDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(InvoicesApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  readonly data = inject<CancelInvoiceDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<CancelInvoiceDialogComponent, boolean>);

  readonly form = this.fb.group({
    reason: ['', [Validators.required, Validators.maxLength(1000)]],
  });
  readonly submitting = signal(false);
  readonly error = signal<string | null>(null);

  submit(): void {
    if (this.submitting()) {
      return;
    }

    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.error.set('invoices.cancel.errors.reasonRequired');
      return;
    }

    this.error.set(null);
    this.submitting.set(true);

    this.api
      .cancelInvoice(
        this.data.invoiceId,
        { reason: this.form.getRawValue().reason },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.toast.success('invoices.cancel.success');
          this.dialogRef.close(true);
        },
        error: (error: ApiError) => {
          this.submitting.set(false);
          // A 422 means the invoice moved out of a cancellable status while
          // the dialog was open — a payment landed, or a credit note was raised.
          if (error.statusCode === 422) {
            this.toast.error(error.message || 'invoices.cancel.errors.notCancellable');
            this.dialogRef.close(true);
            return;
          }
          this.error.set(error.message || 'errors.generic');
        },
      });
  }

  close(): void {
    this.dialogRef.close(false);
  }
}
