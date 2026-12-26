import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ConfirmDialogData } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';

export interface CategoryActionTarget {
  id: number;
  name: string | null;
  is_active: 0 | 1;
}

export interface CategoryMutations {
  destroy(id: number): Observable<unknown>;
  toggleActive(id: number): Observable<unknown>;
}

export interface CategoryActionOutcome {
  onSuccess: () => void;
  onError?: (error: ApiError) => boolean | void;
}

/**
 * Shared confirm/toggle behaviour for the category list and detail screens.
 *
 * Delete warns about orphaned children: `parent_id` has no FK constraint, so
 * deleting a parent leaves children pointing at a missing id
 * (`create_categories_table.php:14` declares a bare `unsignedBigInteger`).
 * `toggle-is-active` is PATCH and NOT idempotent — it writes
 * `!is_active`, so a double-submit flips back; the in-flight guard prevents
 * that and copy must never imply children are affected.
 */
export function createCategoryActions(api: CategoryMutations) {
  const confirm = createConfirmAction();
  const toast = inject(ToastService);
  const destroyRef = inject(DestroyRef);
  const togglingId = signal<number | null>(null);

  return {
    togglingId: togglingId.asReadonly(),

    confirmDelete(target: CategoryActionTarget, outcome: CategoryActionOutcome): void {
      const data: ConfirmDialogData = {
        title: 'categories.delete.title',
        body: 'categories.delete.prompt',
        bodyParams: { name: target.name ?? `#${target.id}` },
        confirmLabel: 'categories.actions.delete',
        destructive: true,
      };

      confirm.run(data, () => api.destroy(target.id), {
        success: 'categories.delete.success',
        onSuccess: outcome.onSuccess,
        onError: outcome.onError,
      });
    },

    toggleActive(target: CategoryActionTarget, outcome: CategoryActionOutcome): void {
      if (togglingId() !== null) {
        return;
      }

      togglingId.set(target.id);
      api
        .toggleActive(target.id)
        .pipe(takeUntilDestroyed(destroyRef))
        .subscribe({
          next: () => {
            togglingId.set(null);
            toast.success('categories.toggle.success');
            outcome.onSuccess();
          },
          error: (error: ApiError) => {
            togglingId.set(null);
            if (outcome.onError?.(error) === true) {
              return;
            }
            toast.error(error.message);
          },
        });
    },
  };
}
