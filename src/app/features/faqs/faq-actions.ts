import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ConfirmDialogData } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';

export interface FaqActionTarget {
  id: number;
  label: string | null;
}

export interface FaqMutations {
  destroy(id: number): Observable<unknown>;
  toggleActive(id: number): Observable<unknown>;
}

export interface FaqActionOutcome {
  onSuccess: () => void;
  onError?: (error: ApiError) => boolean | void;
}

/**
 * Shared confirm/toggle behaviour for both FAQ screens and both category
 * screens — one factory, parameterised by i18n namespace, because the two
 * resources behave identically.
 *
 * `toggle-is-active` is PATCH and **not idempotent** (`! is_active`), so an
 * in-flight guard prevents a double-submit flip, and the response carries no
 * state, so every success refetches.
 */
export function createFaqActions(namespace: 'faqs' | 'faqCategories', api: FaqMutations) {
  const confirm = createConfirmAction();
  const toast = inject(ToastService);
  const destroyRef = inject(DestroyRef);
  const togglingId = signal<number | null>(null);

  return {
    togglingId: togglingId.asReadonly(),

    confirmDelete(target: FaqActionTarget, outcome: FaqActionOutcome): void {
      const data: ConfirmDialogData = {
        title: `${namespace}.delete.title`,
        body: `${namespace}.delete.prompt`,
        bodyParams: { name: target.label ?? `#${target.id}` },
        confirmLabel: `${namespace}.delete.confirm`,
        destructive: true,
      };

      confirm.run(data, () => api.destroy(target.id), {
        success: `${namespace}.delete.success`,
        onSuccess: outcome.onSuccess,
        onError: outcome.onError,
      });
    },

    toggleActive(target: FaqActionTarget, outcome: FaqActionOutcome): void {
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
            toast.success(`${namespace}.toggle.success`);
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
