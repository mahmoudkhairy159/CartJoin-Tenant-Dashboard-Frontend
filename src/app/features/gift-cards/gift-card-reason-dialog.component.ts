import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogActions, MatDialogContent, MatDialogRef, MatDialogTitle } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';

export interface GiftCardReasonDialogData {
  title: string;
  body?: string;
  bodyParams?: Record<string, unknown>;
  confirmLabel: string;
  destructive?: boolean;
}

@Component({
  selector: 'app-gift-card-reason-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatDialogActions, MatDialogContent, MatDialogTitle, ReactiveFormsModule, TranslatePipe],
  template: `
    <form class="create-dialog-box app-dialog" (ngSubmit)="submit()">
      <div mat-dialog-title>{{ data.title | translate }}</div>
      <div mat-dialog-content>
        @if (data.body; as body) {
          <p>{{ body | translate: data.bodyParams }}</p>
        }
        <div class="tagus-form-group">
          <label for="gift-card-decision-reason" class="d-block mb-12 fw-medium">
            {{ 'giftCardApprovals.reason' | translate }}
          </label>
          <textarea id="gift-card-decision-reason" class="input-control" rows="3"
            maxlength="500" [formControl]="reason" required></textarea>
        </div>
      </div>
      <mat-dialog-actions align="end">
        <button mat-flat-button type="button" class="action-button gray" (click)="dismiss()">
          {{ 'actions.cancel' | translate }}
        </button>
        <button mat-flat-button type="submit" class="action-button tagus"
          [class.app-dialog__destructive]="data.destructive" [disabled]="reason.invalid || !reason.value.trim()">
          {{ data.confirmLabel | translate }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class GiftCardReasonDialogComponent {
  readonly data = inject<GiftCardReasonDialogData>(MAT_DIALOG_DATA);
  private readonly dialog = inject(MatDialogRef<GiftCardReasonDialogComponent, string>);
  readonly reason = inject(NonNullableFormBuilder).control('', [Validators.required, Validators.maxLength(500)]);

  dismiss(): void {
    this.dialog.close();
  }

  submit(): void {
    const reason = this.reason.value.trim();
    if (reason && this.reason.valid) {
      this.dialog.close(reason);
    }
  }
}
