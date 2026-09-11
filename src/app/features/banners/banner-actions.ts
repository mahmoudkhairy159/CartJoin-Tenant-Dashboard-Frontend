import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Banner } from '@domain/models/banner.model';
import { ConfirmDialogData } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';

export interface BannerActionTarget {
  id: number;
  title?: string | null;
  is_active: 0 | 1;
}

export interface BannerMutations {
  destroy(id: number): Observable<unknown>;
  toggleActive(id: number): Observable<unknown>;
}

export interface BannerActionOutcome {
  onSuccess: () => void;
  onError?: (error: ApiError) => boolean | void;
}

/**
 * Shared confirm/toggle behaviour for the banner list and detail screens.
 * `toggle-is-active` is PATCH and NOT idempotent — the in-flight guard
 * prevents the double-submit flip; every success refetches (message-only
 * response carries no state).
 */
export function createBannerActions(api: BannerMutations) {
  const confirm = createConfirmAction();
  const toast = inject(ToastService);
  const destroyRef = inject(DestroyRef);
  const togglingId = signal<number | null>(null);

  return {
    togglingId: togglingId.asReadonly(),

    confirmDelete(target: BannerActionTarget, outcome: BannerActionOutcome): void {
      const data: ConfirmDialogData = {
        title: 'banners.delete.title',
        body: 'banners.delete.prompt',
        bodyParams: { name: target.title ?? `#${target.id}` },
        confirmLabel: 'banners.actions.delete',
        destructive: true,
      };

      confirm.run(data, () => api.destroy(target.id), {
        success: 'banners.delete.success',
        onSuccess: outcome.onSuccess,
        onError: outcome.onError,
      });
    },

    toggleActive(target: BannerActionTarget, outcome: BannerActionOutcome): void {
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
            toast.success('banners.toggle.success');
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
