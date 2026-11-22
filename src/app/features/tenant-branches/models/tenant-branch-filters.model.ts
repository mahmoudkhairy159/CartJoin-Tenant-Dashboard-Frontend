import { TenantBranchStatus } from '@domain/enums/tenant-branch-status';
import { FilterSpec, ListQuery } from '@shared/utils/list-query';

/**
 * The branch list uses search. Lookup callers can also request a status.
 */
export type TenantBranchFilters = Record<never, never>;

export const TENANT_BRANCH_FILTER_SPEC: FilterSpec<TenantBranchFilters> = {};

export type TenantBranchListQuery = ListQuery<TenantBranchFilters> & { status?: TenantBranchStatus };

/**
 * `BaseController::indexSortableColumns()` — the branch index goes through
 * `handleIndex`, so the base three sort. `name` lives on
 * `tenant_branch_translations`; `email`/`phone` exist but are folded into the
 * composite identity/address cells, so `id` is the one sortable column shown.
 */
export const TENANT_BRANCH_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;

/** The page sizes every list in this module offers. */
export const TENANT_BRANCH_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
