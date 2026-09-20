import {
  WalletAccountStatus,
  WalletAccountStatusValues,
} from '@domain/enums/wallet-account-status';
import {
  WalletAdjustmentDirection,
  WalletAdjustmentDirectionValues,
} from '@domain/enums/wallet-adjustment-direction';
import {
  WalletAdjustmentStatus,
  WalletAdjustmentStatusValues,
} from '@domain/enums/wallet-adjustment-status';
import {
  WalletLedgerEntryType,
  WalletLedgerEntryTypeValues,
} from '@domain/enums/wallet-ledger-entry-type';
import {
  WalletReconciliationCaseType,
  WalletReconciliationCaseTypeValues,
} from '@domain/enums/wallet-reconciliation-case-type';
import {
  WalletReconciliationSeverity,
  WalletReconciliationSeverityValues,
} from '@domain/enums/wallet-reconciliation-severity';
import {
  WalletReconciliationStatus,
  WalletReconciliationStatusValues,
} from '@domain/enums/wallet-reconciliation-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  stringQueryValue,
} from '@shared/utils/list-query';

/**
 * Each wallet controller forwards a **fixed whitelist** with `$request->only`,
 * so the reachable filters are exactly these — no more, and nothing is
 * sortable anywhere in the module.
 *
 * Two filters exist in the filter classes but are unreachable from this guard
 * because the controllers do not forward them: `walletAccountId` on both the
 * adjustment and case filters, and `dateRange` on the adjustment filter. They
 * are deliberately absent here rather than sent and silently dropped.
 */
export interface WalletAccountFilters {
  search: string;
  status: WalletAccountStatus;
  currency_id: number;
}

export const WALLET_ACCOUNT_FILTER_SPEC: FilterSpec<WalletAccountFilters> = {
  search: stringQueryValue,
  status: intEnumQueryValue(WalletAccountStatusValues),
  currency_id: positiveIntegerQueryValue,
};

export type WalletAccountPageQuery = ListQuery<WalletAccountFilters>;

/**
 * The ledger takes a date range as two separate params, not the
 * `twoElementRange` most of this surface uses, because the service compares
 * `created_at` against each bound independently.
 */
export interface WalletLedgerFilters {
  entry_type: WalletLedgerEntryType;
  date_from: string;
  date_to: string;
}

export const WALLET_LEDGER_FILTER_SPEC: FilterSpec<WalletLedgerFilters> = {
  entry_type: intEnumQueryValue(WalletLedgerEntryTypeValues),
  date_from: stringQueryValue,
  date_to: stringQueryValue,
};

export type WalletLedgerPageQuery = ListQuery<WalletLedgerFilters>;

export interface WalletAdjustmentFilters {
  search: string;
  status: WalletAdjustmentStatus;
  direction: WalletAdjustmentDirection;
}

export const WALLET_ADJUSTMENT_FILTER_SPEC: FilterSpec<WalletAdjustmentFilters> = {
  search: stringQueryValue,
  status: intEnumQueryValue(WalletAdjustmentStatusValues),
  direction: intEnumQueryValue(WalletAdjustmentDirectionValues),
};

export type WalletAdjustmentPageQuery = ListQuery<WalletAdjustmentFilters>;

export interface WalletCaseFilters {
  search: string;
  status: WalletReconciliationStatus;
  severity: WalletReconciliationSeverity;
  /** Snake case on the wire; the controller maps it to the filter's `caseType`. */
  case_type: WalletReconciliationCaseType;
}

export const WALLET_CASE_FILTER_SPEC: FilterSpec<WalletCaseFilters> = {
  search: stringQueryValue,
  status: intEnumQueryValue(WalletReconciliationStatusValues),
  severity: intEnumQueryValue(WalletReconciliationSeverityValues),
  case_type: intEnumQueryValue(WalletReconciliationCaseTypeValues),
};

export type WalletCasePageQuery = ListQuery<WalletCaseFilters>;

/** The page sizes every wallet list offers. */
export const WALLET_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
