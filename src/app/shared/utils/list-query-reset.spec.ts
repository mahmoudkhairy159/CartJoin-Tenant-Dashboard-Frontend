import { createListQueryResetPatch } from './list-query-reset';
import {
  FilterSpec,
  positiveIntegerQueryValue,
  stringQueryValue,
  zeroOrOneQueryValue,
} from './list-query';

/**
 * Switching between a detail page's related tabs must clear the previous tab's
 * list state, otherwise a `?roleId=` left behind by one tab silently filters the
 * next. The patch is the union of the generic list params and every embedded
 * feature's own filter keys, each set to `null`.
 *
 * The specs here are inline rather than imported from features on purpose: this
 * is a property of the helper, and tying it to whichever features happen to
 * exist would make the test churn with every phase.
 */
describe('related tab list query reset', () => {
  const branchFilters: FilterSpec<{ isActive: 0 | 1; search: string }> = {
    isActive: zeroOrOneQueryValue,
    search: stringQueryValue,
  };
  const adminFilters: FilterSpec<{ roleId: number; blocked: 0 | 1 }> = {
    roleId: positiveIntegerQueryValue,
    blocked: zeroOrOneQueryValue,
  };
  const roleFilters: FilterSpec<{ permissionType: number }> = {
    permissionType: positiveIntegerQueryValue,
  };

  it('resets generic list params and the union of every embedded filter spec', () => {
    expect(createListQueryResetPatch(branchFilters, adminFilters, roleFilters)).toEqual({
      page: null,
      per_page: null,
      search: null,
      sortBy: null,
      sortDirection: null,
      isActive: null,
      roleId: null,
      blocked: null,
      permissionType: null,
    });
  });

  it('resets the generic params alone when no feature filters are embedded', () => {
    expect(createListQueryResetPatch()).toEqual({
      page: null,
      per_page: null,
      search: null,
      sortBy: null,
      sortDirection: null,
    });
  });

  it('collapses a key declared by more than one spec', () => {
    const patch = createListQueryResetPatch(adminFilters, {
      roleId: positiveIntegerQueryValue,
    } as FilterSpec<{ roleId: number }>);

    expect(Object.keys(patch).filter((key) => key === 'roleId')).toHaveLength(1);
  });
});
