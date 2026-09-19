import { I18nService } from '@core/i18n/i18n.service';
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
import { WalletExportStatus, WalletExportStatusValues } from '@domain/enums/wallet-export-status';
import { WalletLedgerEntryType, WalletLedgerEntryTypeValues } from '@domain/enums/wallet-ledger-entry-type';
import { WalletReconciliationCaseTypeValues } from '@domain/enums/wallet-reconciliation-case-type';
import {
  WalletReconciliationSeverity,
  WalletReconciliationSeverityValues,
} from '@domain/enums/wallet-reconciliation-severity';
import {
  WalletReconciliationStatus,
  WalletReconciliationStatusValues,
} from '@domain/enums/wallet-reconciliation-status';
import {
  WalletAccount,
  WalletAdjustment,
  WalletLedgerEntry,
  WalletReconciliationCase,
  enumValue,
} from '@domain/models/wallet.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

/**
 * Columns and labels for the wallet screens.
 *
 * Every label comes from the **generated** enum catalogue, not from the
 * `label` the account payload carries. The backend translates that field
 * server-side, and reading it on one screen while the raw-model lists next
 * door have no label at all would make the same status read two ways.
 */

// ---------------------------------------------------------------------------
// Label maps
// ---------------------------------------------------------------------------

function labelMap(
  i18n: I18nService,
  values: readonly number[],
  prefix: string,
): Record<string | number, string> {
  return Object.fromEntries(values.map((value) => [value, i18n.instant(`${prefix}.${value}`)]));
}

export const accountStatusLabels = (i18n: I18nService) =>
  labelMap(i18n, WalletAccountStatusValues, 'wallet.accountStatuses');

export const adjustmentStatusLabels = (i18n: I18nService) =>
  labelMap(i18n, WalletAdjustmentStatusValues, 'wallet.adjustmentStatuses');

export const directionLabels = (i18n: I18nService) =>
  labelMap(i18n, WalletAdjustmentDirectionValues, 'wallet.directions');

export const entryTypeLabels = (i18n: I18nService) =>
  labelMap(i18n, WalletLedgerEntryTypeValues, 'wallet.entryTypes');

export const caseStatusLabels = (i18n: I18nService) =>
  labelMap(i18n, WalletReconciliationStatusValues, 'wallet.caseStatuses');

export const caseTypeLabels = (i18n: I18nService) =>
  labelMap(i18n, WalletReconciliationCaseTypeValues, 'wallet.caseTypes');

export const severityLabels = (i18n: I18nService) =>
  labelMap(i18n, WalletReconciliationSeverityValues, 'wallet.severities');

export const exportStatusLabels = (i18n: I18nService) =>
  labelMap(i18n, WalletExportStatusValues, 'wallet.exportStatuses');

// ---------------------------------------------------------------------------
// Variants
// ---------------------------------------------------------------------------

export function accountStatusVariant(status: number | null): StatusChipVariant {
  return statusTone(status, {
    positive: [WalletAccountStatus.ACTIVE],
    pending: [WalletAccountStatus.FROZEN],
    inactive: [WalletAccountStatus.CLOSED],
    neutral: [WalletAccountStatus.CLOSING],
  });
}

/** `PENDING` is the one waiting on a human, so it is the one that prompts. */
export function adjustmentStatusVariant(status: number | null): StatusChipVariant {
  return statusTone(status, {
    positive: [WalletAdjustmentStatus.POSTED, WalletAdjustmentStatus.APPROVED],
    pending: [WalletAdjustmentStatus.PENDING],
    negative: [WalletAdjustmentStatus.REJECTED, WalletAdjustmentStatus.FAILED],
    // EXPIRED fell to the switch's `default: return 'muted'` — listed explicitly here
    // since statusTone's implicit fallback is 'neutral', not 'muted'.
    inactive: [WalletAdjustmentStatus.EXPIRED],
  });
}

export function caseStatusVariant(status: number | null): StatusChipVariant {
  return statusTone(status, {
    positive: [WalletReconciliationStatus.RESOLVED],
    pending: [WalletReconciliationStatus.INVESTIGATING],
    negative: [WalletReconciliationStatus.OPEN],
    // DISMISSED fell to the switch's `default: return 'muted'` — listed explicitly here
    // since statusTone's implicit fallback is 'neutral', not 'muted'.
    inactive: [WalletReconciliationStatus.DISMISSED],
  });
}

export function severityVariant(severity: number | null): StatusChipVariant {
  return statusTone(severity, {
    negative: [WalletReconciliationSeverity.CRITICAL, WalletReconciliationSeverity.HIGH],
    pending: [WalletReconciliationSeverity.MEDIUM],
    inactive: [WalletReconciliationSeverity.LOW],
  });
}

/** The async export job's status — `QUEUED`/`PROCESSING` are still in flight. */
export function exportStatusVariant(status: number | null): StatusChipVariant {
  return statusTone(status, {
    positive: [WalletExportStatus.COMPLETED],
    pending: [WalletExportStatus.QUEUED, WalletExportStatus.PROCESSING],
    negative: [WalletExportStatus.FAILED],
    inactive: [WalletExportStatus.EXPIRED],
  });
}

/** Money moving in vs. out of the wallet: credit is positive, debit negative. */
export function directionVariant(direction: number | null): StatusChipVariant {
  return statusTone(direction, {
    positive: [WalletAdjustmentDirection.CREDIT],
    negative: [WalletAdjustmentDirection.DEBIT],
  });
}

/**
 * Every ledger entry type is a `*_CREDIT` or `*_DEBIT` case — see
 * `wallet-ledger-entry-type.ts` — so, unlike `direction`, this is a clean
 * two-tone split by suffix rather than a hand-picked list: there is no third
 * bucket to reach for.
 */
const CREDIT_ENTRY_TYPES: readonly WalletLedgerEntryType[] = [
  WalletLedgerEntryType.REFUND_CREDIT,
  WalletLedgerEntryType.REFUND_RESTORATION_CREDIT,
  WalletLedgerEntryType.GOODWILL_CREDIT,
  WalletLedgerEntryType.MANUAL_CREDIT,
  WalletLedgerEntryType.REVERSAL_CREDIT,
  WalletLedgerEntryType.CORRECTION_CREDIT,
  WalletLedgerEntryType.MIGRATION_CREDIT,
];

const DEBIT_ENTRY_TYPES: readonly WalletLedgerEntryType[] = [
  WalletLedgerEntryType.MANUAL_DEBIT,
  WalletLedgerEntryType.CHECKOUT_DEBIT,
  WalletLedgerEntryType.REVERSAL_DEBIT,
  WalletLedgerEntryType.CORRECTION_DEBIT,
  WalletLedgerEntryType.MIGRATION_DEBIT,
  WalletLedgerEntryType.RECOVERY_OFFSET_DEBIT,
];

export function entryTypeVariant(entryType: number | null): StatusChipVariant {
  return statusTone(entryType, {
    positive: CREDIT_ENTRY_TYPES,
    negative: DEBIT_ENTRY_TYPES,
  });
}

// ---------------------------------------------------------------------------
// Columns
// ---------------------------------------------------------------------------

export function accountColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<WalletAccount>[] {
  const dash = i18n.instant('wallet.emptyValue');

  return [
    {
      reference: (row) => ({ type: 'user' as const, id: row.user?.id ?? null }),
      key: 'customer',
      header: i18n.instant('wallet.accounts.columns.customer'),
      cell: (row) => row.user?.name || dash,
    },
    {
      key: 'currency',
      header: i18n.instant('wallet.accounts.columns.currency'),
      cell: (row) => row.currency?.code ?? dash,
    },
    {
      // Decimal strings, printed as they arrived — never parsed.
      key: 'posted_balance',
      header: i18n.instant('wallet.accounts.columns.posted'),
      align: 'end',
    },
    { key: 'held_balance', header: i18n.instant('wallet.accounts.columns.held'), align: 'end' },
    {
      key: 'available_balance',
      header: i18n.instant('wallet.accounts.columns.available'),
      align: 'end',
    },
    { key: 'status', header: i18n.instant('wallet.accounts.columns.status') },
    {
      key: 'last_activity_at',
      header: i18n.instant('wallet.accounts.columns.lastActivity'),
      cell: (row) => formatBackendUtcDateTime(row.last_activity_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function ledgerColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<WalletLedgerEntry>[] {
  const dash = i18n.instant('wallet.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      key: 'created_at',
      header: i18n.instant('wallet.ledger.columns.date'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'entry_type', header: i18n.instant('wallet.ledger.columns.type') },
    { key: 'amount', header: i18n.instant('wallet.ledger.columns.amount'), align: 'end' },
    {
      key: 'balance_after',
      header: i18n.instant('wallet.ledger.columns.balanceAfter'),
      align: 'end',
    },
    {
      key: 'description',
      header: i18n.instant('wallet.ledger.columns.description'),
      cell: (row) => row.description ?? dash,
    },
  ];
}

export function adjustmentColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<WalletAdjustment>[] {
  const dash = i18n.instant('wallet.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      // Named `account`, not `customer`: it links to the wallet account, while
      // the account list's `customer` column is a reference to the user.
      key: 'account',
      header: i18n.instant('wallet.adjustments.columns.customer'),
      cell: (row) => row.wallet_account?.user?.name || dash,
    },
    { key: 'direction', header: i18n.instant('wallet.adjustments.columns.direction') },
    { key: 'amount', header: i18n.instant('wallet.adjustments.columns.amount'), align: 'end' },
    { key: 'status', header: i18n.instant('wallet.adjustments.columns.status') },
    {
      key: 'reason_code',
      header: i18n.instant('wallet.adjustments.columns.reason'),
      cell: (row) => row.reason_code ?? dash,
    },
    {
      key: 'requested_at',
      header: i18n.instant('wallet.adjustments.columns.requestedAt'),
      cell: (row) => formatBackendUtcDateTime(row.requested_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function caseColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<WalletReconciliationCase>[] {
  const dash = i18n.instant('wallet.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
      // Keyed on `public_id`: `/wallet/reconciliation-cases/:publicId` is
      // `whereUuid`-constrained. Matches `WalletCaseListComponent.detailLink`.
      reference: (row) => ({ type: 'wallet-case' as const, id: row.public_id }),
    },
    { key: 'case_type', header: i18n.instant('wallet.cases.columns.type') },
    { key: 'severity', header: i18n.instant('wallet.cases.columns.severity') },
    { key: 'status', header: i18n.instant('wallet.cases.columns.status') },
    {
      key: 'difference_amount',
      header: i18n.instant('wallet.cases.columns.difference'),
      cell: (row) => row.difference_amount ?? dash,
      align: 'end',
    },
    {
      key: 'detected_at',
      header: i18n.instant('wallet.cases.columns.detectedAt'),
      cell: (row) => formatBackendUtcDateTime(row.detected_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

// ---------------------------------------------------------------------------
// Filters
// ---------------------------------------------------------------------------

export function accountFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('wallet.accounts.filters.status'),
      options: WalletAccountStatusValues.map((value) => ({
        label: i18n.instant(`wallet.accountStatuses.${value}`),
        value,
      })),
    },
  ];
}

export function ledgerFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'entry_type',
      label: i18n.instant('wallet.ledger.filters.entryType'),
      options: WalletLedgerEntryTypeValues.map((value) => ({
        label: i18n.instant(`wallet.entryTypes.${value}`),
        value,
      })),
    },
  ];
}

export function adjustmentFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('wallet.adjustments.filters.status'),
      options: WalletAdjustmentStatusValues.map((value) => ({
        label: i18n.instant(`wallet.adjustmentStatuses.${value}`),
        value,
      })),
    },
    {
      key: 'direction',
      label: i18n.instant('wallet.adjustments.filters.direction'),
      options: WalletAdjustmentDirectionValues.map((value) => ({
        label: i18n.instant(`wallet.directions.${value}`),
        value,
      })),
    },
  ];
}

export function caseFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('wallet.cases.filters.status'),
      options: WalletReconciliationStatusValues.map((value) => ({
        label: i18n.instant(`wallet.caseStatuses.${value}`),
        value,
      })),
    },
    {
      key: 'severity',
      label: i18n.instant('wallet.cases.filters.severity'),
      options: WalletReconciliationSeverityValues.map((value) => ({
        label: i18n.instant(`wallet.severities.${value}`),
        value,
      })),
    },
    {
      key: 'case_type',
      label: i18n.instant('wallet.cases.filters.caseType'),
      options: WalletReconciliationCaseTypeValues.map((value) => ({
        label: i18n.instant(`wallet.caseTypes.${value}`),
        value,
      })),
    },
  ];
}

/** Reads a row's enum whichever wire shape it arrived in, for a status chip. */
export function chipValue(value: unknown): number {
  return enumValue(value) ?? 0;
}
