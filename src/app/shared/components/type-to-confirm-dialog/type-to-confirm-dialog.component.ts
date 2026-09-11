import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

export interface TypeToConfirmDialogData {
  title: string;
  prompt: string;
  expectedValue: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

/**
 * Destructive-action guard in Tagus's `.create-dialog-box` chrome: the confirm
 * button stays disabled until the operator types the expected value verbatim.
 */
@Component({
  selector: 'app-type-to-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    FormsModule,
    MatButtonModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatFormFieldModule,
    MatInputModule,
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
        <p>{{ data.prompt | translate }}</p>

        <div class="tagus-form-group without-icon">
          <label class="d-block mb-12 fw-semibold gray-color" [attr.for]="inputId">
            {{ data.expectedValue }}
          </label>
          <mat-form-field appearance="fill">
            <mat-label>{{ data.expectedValue }}</mat-label>
            <input
              matInput
              [id]="inputId"
              [ngModel]="typed()"
              (ngModelChange)="typed.set($event)"
              autocomplete="off"
            />
          </mat-form-field>
        </div>
      </div>

      <mat-dialog-actions align="end">
        <button mat-flat-button class="gray" type="button" (click)="close(false)">
          {{ (data.cancelLabel ?? 'dialog.cancel') | translate }}
        </button>
        <button
          mat-flat-button
          class="tagus app-dialog__destructive"
          type="button"
          [disabled]="typed() !== data.expectedValue"
          (click)="close(true)"
        >
          {{ (data.confirmLabel ?? 'profile.actions.closeAccount') | translate }}
        </button>
      </mat-dialog-actions>
    </div>
  `,
  styles: `
    .app-dialog [mat-dialog-content] > p {
      color: var(--paragraphColor);
    }

    /* Destructive confirms swap hera blue for Tagus's danger color. Specificity
       outranks the global .tagus.mat-unthemed token mapping. */
    .app-dialog .mat-mdc-unelevated-button.app-dialog__destructive {
      --mdc-filled-button-container-color: var(--appNegativeColor);
      --mat-button-filled-container-color: var(--appNegativeColor);

      &:hover {
        --mdc-filled-button-container-color: var(--appNegativeColor);
        --mat-button-filled-container-color: var(--appNegativeColor);
      }
    }
  `,
})
export class TypeToConfirmDialogComponent {
  readonly data = inject<TypeToConfirmDialogData>(MAT_DIALOG_DATA);
  readonly typed = signal('');
  readonly inputId = `type-to-confirm-${nextDialogId++}`;

  private readonly dialogRef = inject(MatDialogRef<TypeToConfirmDialogComponent, boolean>);

  close(result: boolean): void {
    this.dialogRef.close(result);
  }
}

let nextDialogId = 0;
