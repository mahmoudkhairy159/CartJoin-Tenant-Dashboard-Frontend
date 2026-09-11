import { DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { Observable, filter, switchMap } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ConfirmDialogComponent, ConfirmDialogData } from './confirm-dialog.component';

export interface ConfirmActionOptions {
  /** i18n key toasted once the action succeeds. */
  success: string;
  /** Runs after a successful action — usually the list controller's `reload()`. */
  onSuccess?: () => void;
  /**
   * Optional error handler. Return `true` when the caller handled the error
   * (e.g. detail 404 → not-found); otherwise a toast is shown.
   */
  onError?: (error: ApiError) => boolean | void;
}

export interface ConfirmAction {
  run<T>(data: ConfirmDialogData, action: () => Observable<T>, options: ConfirmActionOptions): void;
}

/**
 * The confirm → mutate → toast → refresh pipeline every destructive action
 * shares (§15 requires a confirm dialog on all of them). Construct it from a
 * component field initializer, like `createAsyncFormSubmit`:
 *
 * ```ts
 * private readonly confirm = createConfirmAction();
 *
 * confirmDelete(role: Role): void {
 *   this.confirm.run(
 *     { title: 'roles.delete.title', body: 'roles.delete.body', destructive: true },
 *     () => this.rolesApi.destroy(role.id),
 *     { success: 'roles.delete.success', onSuccess: () => this.list.reload() },
 *   );
 * }
 * ```
 */
export function createConfirmAction(): ConfirmAction {
  const dialog = inject(MatDialog);
  const toast = inject(ToastService);
  const destroyRef = inject(DestroyRef);

  return {
    run: (data, action, options) => {
      dialog
        .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, { data })
        .afterClosed()
        .pipe(
          filter((confirmed) => confirmed === true),
          switchMap(() => action()),
          takeUntilDestroyed(destroyRef),
        )
        .subscribe({
          next: () => {
            // Status endpoints return message-only envelopes. ApiClient.unwrap()
            // discards the message, so "changed" and "already in that state" are
            // indistinguishable here — both read as success.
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
