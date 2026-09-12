import { PromotionStatus, PromotionStatusValues } from '@domain/enums/promotion-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  stringQueryValue,
} from '@shared/utils/list-query';

/**
 * `PromotionController::indexFilters` whitelists `search, status, type,
 * dateRange` before merging the acting tenant in server-side.
 *
 * `PromotionFilter` also implements `priority` and `isStackable`, neither of
 * which the controller forwards — so neither is offered. `dateRange` is a pair
 * with no shared control, as everywhere else on this surface.
 *
 * **`type` is a free string**, not an enum, so it is a text filter rather than
 * a select: the backend ships no catalogue of accepted values.
 */
export interface PromotionFilters {
  status: PromotionStatus;
  type: string;
}

export const PROMOTION_FILTER_SPEC: FilterSpec<PromotionFilters> = {
  status: intEnumQueryValue(PromotionStatusValues),
  type: stringQueryValue,
};

export type PromotionPageQuery = ListQuery<PromotionFilters>;
