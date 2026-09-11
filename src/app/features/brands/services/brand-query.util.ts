import { QueryParamValue } from '@core/api/query-params.util';
import { ListQuerySort } from '@shared/utils/list-query';
import { BRAND_SORTABLE_COLUMNS, BrandListQuery } from '../models/brand-filters.model';

export function brandSortParams(sort: ListQuerySort | undefined): Record<string, QueryParamValue> {
  if (!sort || !(BRAND_SORTABLE_COLUMNS as readonly string[]).includes(sort.field)) {
    return {};
  }

  return { sortBy: sort.field, sortDirection: sort.direction };
}

export function brandListParams(query: BrandListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    isActive: query.isActive,
    websiteUrl: query.websiteUrl,
    ...brandSortParams(query.sort),
  };
}
