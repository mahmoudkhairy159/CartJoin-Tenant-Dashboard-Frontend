import { QueryParamValue } from '@core/api/query-params.util';
import { sortQueryParams } from '@shared/utils/list-query';
import { PROMOTION_SORTABLE_COLUMNS, PromotionPageQuery } from '../models/promotion-filters.model';

/** `BaseController::handleIndex` reads `per_page` and defaults to 10. */
export const PROMOTION_PAGE_SIZE = 10;

export function promotionListParams(query: PromotionPageQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? PROMOTION_PAGE_SIZE,
    search: query.search,
    status: query.status,
    type: query.type,
    ...sortQueryParams(query.sort, PROMOTION_SORTABLE_COLUMNS),
  };
}
