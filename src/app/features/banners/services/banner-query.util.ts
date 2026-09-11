import { QueryParamValue } from '@core/api/query-params.util';
import { ListQuerySort } from '@shared/utils/list-query';
import {
  BANNER_SORTABLE_COLUMNS,
  BannerListQuery,
} from '../models/banner-filters.model';

export function bannerSortParams(
  sort: ListQuerySort | undefined,
): Record<string, QueryParamValue> {
  if (!sort || !(BANNER_SORTABLE_COLUMNS as readonly string[]).includes(sort.field)) {
    return {};
  }

  return { sortBy: sort.field, sortDirection: sort.direction };
}

export function bannerListParams(query: BannerListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    isActive: query.isActive,
    placement: query.placement,
    ...bannerSortParams(query.sort),
  };
}
