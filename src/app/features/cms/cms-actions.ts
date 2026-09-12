import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { ConfirmDialogData } from '@shared/components/confirm-dialog/confirm-dialog.component';

/** The three CMS i18n namespaces, which are also the three resources. */
export type CmsNamespace = 'cmsPages' | 'contentBlocks' | 'navigationMenus';

export interface CmsActionTarget {
  id: number;
  label: string | null;
}

export interface CmsMutations {
  destroy(id: number): Observable<unknown>;
  /** Absent for pages: they have no `toggle-is-active` route. */
  toggleActive?(id: number): Observable<unknown>;
}

export interface CmsActionOutcome {
  onSuccess: () => void;
  onError?: (error: ApiError) => boolean | void;
}

/**
 * Shared confirm/toggle behaviour for the three CMS screens.
 *
 * `toggle-is-active` is PATCH and **not idempotent** (`is_active ? 0 : 1`), so
 * an in-flight guard prevents a double-submit flip, and the response carries
 * no state, so every success refetches.
 */
export function createCmsActions(namespace: CmsNamespace, api: CmsMutations) {
  const confirm = createConfirmAction();
  const toast = inject(ToastService);
  const destroyRef = inject(DestroyRef);
  const togglingId = signal<number | null>(null);

  return {
    togglingId: togglingId.asReadonly(),

    confirmDelete(target: CmsActionTarget, outcome: CmsActionOutcome): void {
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

    toggleActive(target: CmsActionTarget, outcome: CmsActionOutcome): void {
      // Pages have no toggle route, so the mutation is optional here.
      if (!api.toggleActive || togglingId() !== null) {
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
