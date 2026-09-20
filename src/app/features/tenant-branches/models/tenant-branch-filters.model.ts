import { FilterSpec, ListQuery } from '@shared/utils/list-query';

/**
 * Branches have **no filters** on this surface.
 *
 * `TenantBranchFilter` implements only `search()` and `tenantId()`, and
 * `TenantBranchController::indexFilters()` merges
 * `['tenant_id' => $this->tenantId()]` over the request, so the acting store is
 * fixed and the one remaining filter is not ours to send.
 *
 * The controller also accepts `createdBetween`, `createdBy` and `updatedBy`, but
 * the filter class implements none of them: the platform's filter mechanism
 * ignores a key with no matching method, so a request carrying them returns the
 * *unfiltered* collection. They are deliberately not declared — a control that
 * looks like it works while doing nothing is worse than no control.
 */
export type TenantBranchFilters = Record<never, never>;

export const TENANT_BRANCH_FILTER_SPEC: FilterSpec<TenantBranchFilters> = {};

export type TenantBranchListQuery = ListQuery<TenantBranchFilters>;

/**
 * `BaseController::indexSortableColumns()` — the branch index goes through
 * `handleIndex`, so the base three sort. `name` lives on
 * `tenant_branch_translations`; `email`/`phone` exist but are folded into the
 * composite identity/address cells, so `id` is the one sortable column shown.
 */
export const TENANT_BRANCH_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;

/** The page sizes every list in this module offers. */
export const TENANT_BRANCH_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
