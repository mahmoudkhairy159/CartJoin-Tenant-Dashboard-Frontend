import { PayoutStatus, PayoutStatusValues } from '@domain/enums/payout-status';
import { SettlementCadence, SettlementCadenceValues } from '@domain/enums/settlement-cadence';
import { SettlementStatus, SettlementStatusValues } from '@domain/enums/settlement-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  stringQueryValue,
  twoElementRangeQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * All three controllers forward `$request->query()` wholesale, so each
 * `ModelFilter` is reachable in full and the keys are the filter methods'
 * **camelCase** names.
 *
 * ⚠️ Every filter class here implements `tenantId` as well. It is deliberately
 * absent from these specs: the repositories scope by the JWT's tenant before
 * filtering, so the parameter could only narrow to nothing, and sending it
 * would break this dashboard's first rule.
 *
 * Nothing is sortable — each repository applies its own fixed order.
 */
export interface SettlementFilters {
  search: string;
  status: SettlementStatus;
  vendorId: number;
  currencyId: number;
  settlementNumber: string;
  /** Two independent bounds on the settlement period, not a range pair. */
  periodFrom: string;
  periodTo: string;
  dateRange: readonly [string, string];
}

export const SETTLEMENT_FILTER_SPEC: FilterSpec<SettlementFilters> = {
  search: stringQueryValue,
  status: intEnumQueryValue(SettlementStatusValues),
  vendorId: positiveIntegerQueryValue,
  currencyId: positiveIntegerQueryValue,
  settlementNumber: stringQueryValue,
  periodFrom: stringQueryValue,
  periodTo: stringQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type SettlementPageQuery = ListQuery<SettlementFilters>;

/**
 * `staleProcessing` and `paidMissingEvidence` are operational triage filters:
 * transfers stuck in processing for N hours, and paid payouts with no
 * reference. Both are reachable and both are offered.
 */
export interface PayoutFilters {
  search: string;
  status: PayoutStatus;
  vendorId: number;
  settlementId: number;
  currencyId: number;
  payoutNumber: string;
  transferReference: string;
  /** Hours, not a boolean — the filter compares `processing_at`. */
  staleProcessing: number;
  paidMissingEvidence: 0 | 1;
  amountRange: readonly [string, string];
  dateRange: readonly [string, string];
}

export const PAYOUT_FILTER_SPEC: FilterSpec<PayoutFilters> = {
  search: stringQueryValue,
  status: intEnumQueryValue(PayoutStatusValues),
  vendorId: positiveIntegerQueryValue,
  settlementId: positiveIntegerQueryValue,
  currencyId: positiveIntegerQueryValue,
  payoutNumber: stringQueryValue,
  transferReference: stringQueryValue,
  staleProcessing: positiveIntegerQueryValue,
  paidMissingEvidence: zeroOrOneQueryValue,
  amountRange: twoElementRangeQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type PayoutPageQuery = ListQuery<PayoutFilters>;

export interface SettlementSettingFilters {
  search: string;
  vendorId: number;
  currencyId: number;
  cadence: SettlementCadence;
  isEnabled: 0 | 1;
}

export const SETTLEMENT_SETTING_FILTER_SPEC: FilterSpec<SettlementSettingFilters> = {
  search: stringQueryValue,
  vendorId: positiveIntegerQueryValue,
  currencyId: positiveIntegerQueryValue,
  cadence: intEnumQueryValue(SettlementCadenceValues),
  isEnabled: zeroOrOneQueryValue,
};

export type SettlementSettingPageQuery = ListQuery<SettlementSettingFilters>;

/** The page sizes every settlements list offers. */
export const SETTLEMENT_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
