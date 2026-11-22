import { DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { TenantBranchesApiService } from './services/tenant-branches-api.service';

/** The fields both the list row and the detail record supply for delete. */
export interface TenantBranchActionTarget {
  id: number;
  name: string;
}

export interface TenantBranchActionOutcome {
  /** Runs after the mutation succeeds — reload the list, or navigate away. */
  onSuccess: () => void;
  /** Return `true` to suppress the error toast (detail 404 → not-found). */
  onError?: (error: ApiError) => boolean | void;
}

/**
 * The confirmed delete a branch record exposes, shared by the list and detail
 * screens so the dialog copy and toast keys cannot drift apart.
 *
 * Read the removal preview before confirming permanent deletion.
 *
 * Must be called from an injection context (a component field initializer).
 */
export function createTenantBranchActions(
  branchesApi: TenantBranchesApiService,
): TenantBranchActions {
  const confirm = createConfirmAction();
  const destroyRef = inject(DestroyRef);
  const toast = inject(ToastService);

  return {
    confirmDelete(branch, outcome) {
      branchesApi.removalPreview(branch.id).pipe(takeUntilDestroyed(destroyRef)).subscribe({
        next: (preview) => {
          if (!preview?.can_delete) {
            toast.error('tenantBranches.operations.cannotDelete');
            return;
          }
          confirm.run(
            {
              title: 'tenantBranches.delete.title',
              body: 'tenantBranches.delete.prompt',
              bodyParams: { name: branch.name },
              confirmLabel: 'tenantBranches.actions.delete',
              destructive: true,
            },
            () => branchesApi.destroy(branch.id),
            {
              success: 'tenantBranches.delete.success',
              onSuccess: outcome.onSuccess,
              onError: outcome.onError,
            },
          );
        },
        error: (error: ApiError) => {
          if (!outcome.onError?.(error)) toast.error(error.message || 'errors.generic');
        },
      });
    },
  };
}

export interface TenantBranchActions {
  confirmDelete(branch: TenantBranchActionTarget, outcome: TenantBranchActionOutcome): void;
}
