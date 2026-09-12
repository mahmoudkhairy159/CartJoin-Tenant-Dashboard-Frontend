import { QueryParamValue } from '@core/api/query-params.util';
import { GiftCardPageQuery } from '../models/gift-card-filters.model';

/** `GiftCardController::index` reads `per_page` and defaults to 15. */
export const GIFT_CARD_PAGE_SIZE = 15;

export function giftCardListParams(query: GiftCardPageQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? GIFT_CARD_PAGE_SIZE,
    search: query.search,
    status: query.status,
    type: query.type,
    currencyId: query.currencyId,
    ownerUserId: query.ownerUserId,
    purchaserUserId: query.purchaserUserId,
    orderId: query.orderId,
  };
}
