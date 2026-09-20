import {
  LoyaltyAccountStatus,
  LoyaltyAccountStatusValues,
} from '@domain/enums/loyalty-account-status';
import {
  LoyaltyAdjustmentStatus,
  LoyaltyAdjustmentStatusValues,
} from '@domain/enums/loyalty-adjustment-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
} from '@shared/utils/list-query';

/**
 * ⚠️ **Most of this module's lists take no filters at all.**
 *
 * `listTiers` and `listVersions` accept a `$filters` array and then never read
 * it — they order by `sort_order` and `version_number` and paginate. Offering
 * controls there would be offering controls that do nothing, so neither has a
 * filter spec.
 *
 * `listAccounts` reads `status` and `tier_id`, and — because the controller
 * hands `$request->all()` to `LoyaltyAccountFilter` — `search`, which matches
 * the account's public id, the customer's name/email/phone, and the program's
 * and tier's code/name. `LoyaltyAdjustmentService::list` reads exactly
 * `status` and no `search`. Nothing is sortable — every list applies its own
 * fixed order.
 */
export interface LoyaltyAccountFilters {
  status: LoyaltyAccountStatus;
  /** The tier's **numeric** id, which is what the query compares. */
  tier_id: number;
}

export const LOYALTY_ACCOUNT_FILTER_SPEC: FilterSpec<LoyaltyAccountFilters> = {
  status: intEnumQueryValue(LoyaltyAccountStatusValues),
  tier_id: positiveIntegerQueryValue,
};

export type LoyaltyAccountPageQuery = ListQuery<LoyaltyAccountFilters>;

export interface LoyaltyAdjustmentFilters {
  status: LoyaltyAdjustmentStatus;
}

export const LOYALTY_ADJUSTMENT_FILTER_SPEC: FilterSpec<LoyaltyAdjustmentFilters> = {
  status: intEnumQueryValue(LoyaltyAdjustmentStatusValues),
};

export type LoyaltyAdjustmentPageQuery = ListQuery<LoyaltyAdjustmentFilters>;

/** Versions and tiers paginate but filter nothing. */
export type LoyaltyPlainPageQuery = ListQuery;

/** The page sizes every loyalty list offers. */
export const LOYALTY_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
