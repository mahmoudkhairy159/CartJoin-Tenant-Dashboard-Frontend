import { GiftCardStatus, GiftCardStatusValues } from '@domain/enums/gift-card-status';
import { GiftCardType, GiftCardTypeValues } from '@domain/enums/gift-card-type';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
} from '@shared/utils/list-query';

/**
 * `GiftCardController::index` forwards **the whole query string**
 * (`request()->all()`) into `GiftCardFilter`, so every method that class
 * implements is reachable: `search, status, type, currencyId, purchaserUserId,
 * ownerUserId, orderId, amountRange, dateRange`.
 *
 * The two ranges are pairs with no shared control, as everywhere else on this
 * surface. `purchaserUserId` and `ownerUserId` are relationship-scope keys,
 * used when this list is embedded on a customer page rather than picked from a
 * toolbar.
 *
 * **Nothing is sortable.** `listForTenant` applies `latest()` and never reads
 * `sortBy`, so newest-first is the only order there is.
 */
export interface GiftCardFilters {
  status: GiftCardStatus;
  type: GiftCardType;
  currencyId: number;
  /** Relationship-scope keys; no toolbar control. */
  ownerUserId: number;
  purchaserUserId: number;
  orderId: number;
}

export const GIFT_CARD_FILTER_SPEC: FilterSpec<GiftCardFilters> = {
  status: intEnumQueryValue(GiftCardStatusValues),
  type: intEnumQueryValue(GiftCardTypeValues),
  currencyId: positiveIntegerQueryValue,
  ownerUserId: positiveIntegerQueryValue,
  purchaserUserId: positiveIntegerQueryValue,
  orderId: positiveIntegerQueryValue,
};

export type GiftCardPageQuery = ListQuery<GiftCardFilters>;
