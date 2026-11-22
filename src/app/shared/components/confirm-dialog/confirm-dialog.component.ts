import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { TranslatePipe } from '@ngx-translate/core';

export interface ConfirmDialogData {
  title: string;
  body: string;
  /** Interpolation params for the body key, when the copy names a record ({{name}}…). */
  bodyParams?: Record<string, unknown>;
  detail?: { label: string; value: string };
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

/**
 * Generic confirmation dialog in Tagus's `.create-dialog-box` chrome: title
 * row with close button, body, and a right-aligned button row
 * (`mat-flat-button.gray` cancel + `.tagus` confirm; destructive confirms use
 * Tagus's danger color instead of hera blue).
 */
@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    BidiTranslateComponent,
    MatButtonModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    TranslatePipe,
  ],
  template: `
    <div class="create-dialog-box app-dialog">
      <div mat-dialog-title class="title d-flex align-items-center justify-content-space-between">
        <h4 class="mb-0">{{ data.title | translate }}</h4>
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
        <p class="mb-0"><app-bidi-translate [key]="data.body" [params]="data.bodyParams" /></p>
        @if (data.detail; as detail) {
          <dl class="app-confirm-dialog__detail">
            <dt>{{ detail.label | translate }}</dt>
            <dd><bdi>{{ detail.value }}</bdi></dd>
          </dl>
        }
      </div>

      <mat-dialog-actions align="end">
        <button
          mat-flat-button
          class="action-button app-pressable action-button--secondary small gray"
          type="button"
          cdkFocusInitial
          (click)="close(false)"
        >
          {{ data.cancelLabel ?? 'dialog.cancel' | translate }}
        </button>
        <button
          mat-flat-button
          class="action-button app-pressable action-button--primary small tagus"
          [class.app-dialog__destructive]="data.destructive"
          type="button"
          (click)="close(true)"
        >
          {{ data.confirmLabel ?? 'dialog.confirm' | translate }}
        </button>
      </mat-dialog-actions>
    </div>
  `,
  styles: `
    .app-dialog [mat-dialog-content] {
      color: var(--paragraphColor);
    }
  `,
})
export class ConfirmDialogComponent {
  readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<ConfirmDialogComponent, boolean>);

  close(result: boolean): void {
    this.dialogRef.close(result);
  }
}
