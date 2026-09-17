import { DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { Observable, filter, switchMap } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  TypeToConfirmDialogComponent,
  TypeToConfirmDialogData,
} from './type-to-confirm-dialog.component';

export interface TypeToConfirmActionOptions {
  /** i18n key toasted once the action succeeds. */
  success: string;
  /** Runs after a successful action — usually navigate away or `reload()`. */
  onSuccess?: () => void;
  /**
   * Optional error handler. Return `true` when the caller handled the error
   * (e.g. detail 404 → not-found); otherwise a toast is shown.
   */
  onError?: (error: ApiError) => boolean | void;
}

export interface TypeToConfirmAction {
  run<T>(
    data: TypeToConfirmDialogData,
    action: () => Observable<T>,
    options: TypeToConfirmActionOptions,
  ): void;
}

/**
 * Same confirm → mutate → toast → refresh pipeline as `createConfirmAction`,
 * but the dialog requires typing an expected value before confirm is enabled
 * (tenant delete / account closure).
 */
export function createTypeToConfirmAction(): TypeToConfirmAction {
  const dialog = inject(MatDialog);
  const toast = inject(ToastService);
  const destroyRef = inject(DestroyRef);

  return {
    run: (data, action, options) => {
      dialog
        .open<TypeToConfirmDialogComponent, TypeToConfirmDialogData, boolean>(
          TypeToConfirmDialogComponent,
          { data, panelClass: 'app-dialog-panel' },
        )
        .afterClosed()
        .pipe(
          filter((confirmed) => confirmed === true),
          switchMap(() => action()),
          takeUntilDestroyed(destroyRef),
        )
        .subscribe({
          next: () => {
            toast.success(options.success);
            options.onSuccess?.();
          },
          error: (error: ApiError) => {
            if (options.onError?.(error) === true) {
              return;
            }
            toast.error(error.message);
          },
        });
    },
  };
}
