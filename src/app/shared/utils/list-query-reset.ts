import { FilterSpec, filterKeys } from './list-query';

const GENERIC_LIST_QUERY_KEYS = ['page', 'per_page', 'search', 'sortBy', 'sortDirection'] as const;

/**
 * Builds a Router query-param patch that removes shared list state plus every
 * feature filter declared by the supplied specs.
 */
export function createListQueryResetPatch(
  ...filterSpecs: readonly FilterSpec<object>[]
): Record<string, null> {
  const keys = new Set<string>(GENERIC_LIST_QUERY_KEYS);
  filterSpecs.forEach((spec) => filterKeys(spec).forEach((key) => keys.add(key)));

  return Object.fromEntries([...keys].map((key) => [key, null]));
}
