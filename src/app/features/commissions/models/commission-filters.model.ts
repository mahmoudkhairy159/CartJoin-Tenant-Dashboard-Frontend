import {
  CommissionAdjustmentType,
  CommissionAdjustmentTypeValues,
} from '@domain/enums/commission-adjustment-type';
import {
  CommissionResolutionSource,
  CommissionResolutionSourceValues,
} from '@domain/enums/commission-resolution-source';
import {
  CommissionRuleStatus,
  CommissionRuleStatusValues,
} from '@domain/enums/commission-rule-status';
import { CommissionRuleType, CommissionRuleTypeValues } from '@domain/enums/commission-rule-type';
import { CommissionStatus, CommissionStatusValues } from '@domain/enums/commission-status';
import {
  FilterSpec,
  ListQuery,
  enumQueryValue,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  stringQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';

/**
 * Every commission controller forwards `$request->query()` wholesale, so the
 * whole `ModelFilter` class is reachable and the keys are the filter methods'
 * **camelCase** names — the convention the rest of this surface uses.
 *
 * ⚠️ Each filter class also implements `tenantId`. It is deliberately absent
 * from every spec here: the controllers scope the base query by the JWT's
 * tenant before filtering, so the parameter could only ever narrow the result
 * to nothing, and sending it would break this dashboard's first rule.
 * `no-tenant-scope.spec.ts` enforces that.
 *
 * Nothing in this module is sortable: all three lists apply
 * `orderByDesc('created_at')` and read no `sortBy`.
 */
export interface CommissionFilters {
  search: string;
  orderId: number;
  orderItemId: number;
  vendorId: number;
  currencyId: number;
  status: CommissionStatus;
  resolutionSource: CommissionResolutionSource;
  amountRange: readonly [string, string];
  dateRange: readonly [string, string];
}

export const COMMISSION_FILTER_SPEC: FilterSpec<CommissionFilters> = {
  search: stringQueryValue,
  orderId: positiveIntegerQueryValue,
  orderItemId: positiveIntegerQueryValue,
  vendorId: positiveIntegerQueryValue,
  currencyId: positiveIntegerQueryValue,
  status: intEnumQueryValue(CommissionStatusValues),
  resolutionSource: enumQueryValue(CommissionResolutionSourceValues),
  amountRange: twoElementRangeQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type CommissionPageQuery = ListQuery<CommissionFilters>;

export interface CommissionRuleFilters {
  search: string;
  status: CommissionRuleStatus;
  vendorId: number;
  categoryId: number;
  productId: number;
  type: CommissionRuleType;
}

export const COMMISSION_RULE_FILTER_SPEC: FilterSpec<CommissionRuleFilters> = {
  search: stringQueryValue,
  status: enumQueryValue(CommissionRuleStatusValues),
  vendorId: positiveIntegerQueryValue,
  categoryId: positiveIntegerQueryValue,
  productId: positiveIntegerQueryValue,
  type: enumQueryValue(CommissionRuleTypeValues),
};

export type CommissionRulePageQuery = ListQuery<CommissionRuleFilters>;

export interface CommissionAdjustmentFilters {
  search: string;
  vendorId: number;
  orderId: number;
  orderItemId: number;
  refundId: number;
  orderItemCommissionId: number;
  currencyId: number;
  type: CommissionAdjustmentType;
  amountRange: readonly [string, string];
  dateRange: readonly [string, string];
}

export const COMMISSION_ADJUSTMENT_FILTER_SPEC: FilterSpec<CommissionAdjustmentFilters> = {
  search: stringQueryValue,
  vendorId: positiveIntegerQueryValue,
  orderId: positiveIntegerQueryValue,
  orderItemId: positiveIntegerQueryValue,
  refundId: positiveIntegerQueryValue,
  orderItemCommissionId: positiveIntegerQueryValue,
  currencyId: positiveIntegerQueryValue,
  type: intEnumQueryValue(CommissionAdjustmentTypeValues),
  amountRange: twoElementRangeQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type CommissionAdjustmentPageQuery = ListQuery<CommissionAdjustmentFilters>;

/** The page sizes every commissions list offers. */
export const COMMISSION_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
