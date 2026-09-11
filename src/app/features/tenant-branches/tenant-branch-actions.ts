import { ApiError } from '@core/models/api-error.model';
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
 * Branches have no active state (R-105), so there is deliberately no toggle.
 * Delete uses a simple confirm naming the branch — not type-to-confirm.
 *
 * Must be called from an injection context (a component field initializer).
 */
export function createTenantBranchActions(
  branchesApi: TenantBranchesApiService,
): TenantBranchActions {
  const confirm = createConfirmAction();

  return {
    confirmDelete(branch, outcome) {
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
  };
}

export interface TenantBranchActions {
  confirmDelete(branch: TenantBranchActionTarget, outcome: TenantBranchActionOutcome): void;
}
