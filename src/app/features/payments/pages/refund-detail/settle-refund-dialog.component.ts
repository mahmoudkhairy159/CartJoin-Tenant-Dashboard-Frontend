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
import { Refund } from '@domain/models/payment.model';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PaymentsApiService } from '../../services/payments-api.service';

export interface SettleRefundDialogData {
  refund: Refund;
}

const SETTLEMENT_REFERENCE_MAX = 255;
const COMMENT_MAX = 1000;
const PROOF_MAX_BYTES = 5 * 1024 * 1024;
const PROOF_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

/**
 * Confirms a **manual settlement**: the money was moved by hand, and this
 * dialog records how to prove it.
 *
 * ⚠️ **The settlement reference is required** — it is the bank/gateway receipt
 * the backend stores against the refund (max 255). The proof file is optional
 * and must be pdf/jpg/png no larger than 5 MB; the same limits are enforced
 * here before a request is sent, and again server-side.
 *
 * The **403 four-eyes answer stays in the dialog**: when the settler is the
 * refund's initiator and lacks `refunds.self-settle`, the backend's message is
 * shown next to the form rather than as a toast, so nothing typed is lost.
 * A 422 means the leg moved underneath the dialog — it closes and the parent
 * reloads to show the real state.
 */
@Component({
  selector: 'app-settle-refund-dialog',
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
        <h4 class="mb-0">{{ 'refunds.settle.title' | translate }}</h4>
        <button
          type="button"
          class="close-btn bg-transparent p-0 border-none"
          [attr.aria-label]="'dialog.close' | translate"
          (click)="close(false)"
        >
          <i class="ri-close-fill" aria-hidden="true"></i>
        </button>
      </div>

      <div mat-dialog-content>
        <form [formGroup]="form" (ngSubmit)="submit()">
          <div class="tagus-form-group">
            <label class="d-block mb-12 fw-medium gray-color" for="refund-settlement-reference">
              {{ 'refunds.settle.reference' | translate }}
            </label>
            <input
              id="refund-settlement-reference"
              class="input-control"
              type="text"
              dir="auto"
              maxlength="255"
              formControlName="settlement_reference"
              data-testid="refund-settlement-reference"
              [attr.aria-invalid]="reference.invalid && reference.touched ? true : null"
              aria-describedby="refund-settlement-reference-error"
            />
            @if (reference.invalid && reference.touched) {
              <p class="app-field-error" id="refund-settlement-reference-error" role="alert">
                {{ 'refunds.settle.errors.referenceRequired' | translate }}
              </p>
            }
          </div>

          <div class="tagus-form-group">
            <label class="d-block mb-12 fw-medium gray-color" for="refund-settle-comment">
              {{ 'refunds.settle.comment' | translate }}
            </label>
            <textarea
              id="refund-settle-comment"
              class="input-control"
              rows="2"
              dir="auto"
              maxlength="1000"
              formControlName="comment"
              data-testid="refund-settle-comment"
            ></textarea>
          </div>

          <div class="tagus-form-group">
            <label class="d-block mb-12 fw-medium gray-color" for="refund-settle-proof">
              {{ 'refunds.settle.proof' | translate }}
            </label>
            <input
              id="refund-settle-proof"
              class="input-control"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              (change)="onProofSelected($event)"
              data-testid="refund-settle-proof"
            />
            @if (proofError(); as message) {
              <p class="app-field-error" role="alert" data-testid="refund-settle-proof-error">
                {{ message | translate }}
              </p>
            } @else {
              <p class="muted-color mb-0">{{ 'refunds.settle.proofHint' | translate }}</p>
            }
          </div>

          @if (error(); as message) {
            <p class="app-field-error" role="alert" data-testid="refund-settle-error">
              <bdi dir="auto">{{ message }}</bdi>
            </p>
          }
        </form>
      </div>

      <mat-dialog-actions align="end">
        <button
          mat-flat-button
          class="action-button app-pressable action-button--secondary small gray"
          type="button"
          (click)="close(false)"
        >
          {{ 'actions.cancel' | translate }}
        </button>
        <button
          mat-flat-button
          class="action-button app-pressable action-button--primary small tagus"
          type="button"
          data-testid="refund-settle-confirm"
          [disabled]="submitting()"
          (click)="submit()"
        >
          <i class="ri-check-line" aria-hidden="true"></i>
          {{ 'refunds.actions.settle' | translate }}
        </button>
      </mat-dialog-actions>
    </div>
  `,
  styles: `
    .app-field-error {
      margin: 8px 0 0;
      color: var(--dangerColor);
      font-size: 13px;
    }
  `,
})
export class SettleRefundDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(PaymentsApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  readonly data = inject<SettleRefundDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<SettleRefundDialogComponent, boolean>);

  readonly form = this.fb.group({
    settlement_reference: [
      '',
      [Validators.required, Validators.maxLength(SETTLEMENT_REFERENCE_MAX)],
    ],
    comment: ['', Validators.maxLength(COMMENT_MAX)],
  });
  readonly proof = signal<File | null>(null);
  readonly proofError = signal<string | null>(null);
  readonly submitting = signal(false);
  /** API text — the four-eyes refusal arrives here, so nothing typed is lost. */
  readonly error = signal<string | null>(null);

  get reference() {
    return this.form.controls.settlement_reference;
  }

  onProofSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.proof.set(null);
    this.proofError.set(null);
    if (!file) {
      return;
    }
    if (!PROOF_TYPES.includes(file.type)) {
      this.proofError.set('refunds.settle.errors.proofType');
      input.value = '';
      return;
    }
    if (file.size > PROOF_MAX_BYTES || file.size === 0) {
      this.proofError.set('refunds.settle.errors.proofSize');
      input.value = '';
      return;
    }
    this.proof.set(file);
  }

  submit(): void {
    if (this.submitting() || this.proofError()) {
      return;
    }

    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.error.set(null);
      return;
    }

    const raw = this.form.getRawValue();
    this.error.set(null);
    this.submitting.set(true);

    this.api
      .settleRefund(
        this.data.refund.id,
        {
          settlement_reference: raw.settlement_reference.trim(),
          comment: raw.comment || null,
          proof: this.proof(),
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.toast.success('refunds.settle.success');
          this.dialogRef.close(true);
        },
        error: (error: ApiError) => {
          this.submitting.set(false);
          // The leg moved underneath the dialog — the gateway settled it, or
          // another operator got there first. Close so the parent reloads.
          if (error.statusCode === 422) {
            this.toast.error(error.message || 'refunds.errors.noLongerPending');
            this.dialogRef.close(true);
            return;
          }
          this.error.set(error.message || 'errors.generic');
        },
      });
  }

  close(result: boolean): void {
    this.dialogRef.close(result);
  }
}
