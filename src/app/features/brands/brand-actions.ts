import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Brand } from '@domain/models/brand.model';
import { ConfirmDialogData } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';

export interface BrandActionTarget {
  id: number;
  name: string | null;
  is_active: 0 | 1;
}

export interface BrandMutations {
  destroy(id: number): Observable<unknown>;
  toggleActive(id: number): Observable<unknown>;
}

export interface BrandActionOutcome {
  onSuccess: () => void;
  onError?: (error: ApiError) => boolean | void;
}

/**
 * Shared confirm/toggle behaviour for the brand list and detail screens.
 *
 * Delete is permanent and cascades translation rows — copy says so. The
 * `toggle-is-active` is PATCH and NOT idempotent (`! is_active`), so an
 * in-flight guard prevents the double-submit flip; the response carries no
 * state, so every success refetches.
 */
export function createBrandActions(api: BrandMutations) {
  const confirm = createConfirmAction();
  const toast = inject(ToastService);
  const destroyRef = inject(DestroyRef);
  const togglingId = signal<number | null>(null);

  return {
    togglingId: togglingId.asReadonly(),

    confirmDelete(target: BrandActionTarget, outcome: BrandActionOutcome): void {
      const data: ConfirmDialogData = {
        title: 'brands.delete.title',
        body: 'brands.delete.prompt',
        bodyParams: { name: target.name ?? `#${target.id}` },
        confirmLabel: 'brands.actions.delete',
        destructive: true,
      };

      confirm.run(data, () => api.destroy(target.id), {
        success: 'brands.delete.success',
        onSuccess: outcome.onSuccess,
        onError: outcome.onError,
      });
    },

    toggleActive(target: BrandActionTarget, outcome: BrandActionOutcome): void {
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
            toast.success('brands.toggle.success');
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
