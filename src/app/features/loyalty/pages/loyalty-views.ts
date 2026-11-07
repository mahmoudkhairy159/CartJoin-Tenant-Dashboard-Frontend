import { I18nService } from '@core/i18n/i18n.service';
import {
  LoyaltyAccountStatus,
  LoyaltyAccountStatusValues,
} from '@domain/enums/loyalty-account-status';
import {
  LoyaltyAdjustmentStatus,
  LoyaltyAdjustmentStatusValues,
} from '@domain/enums/loyalty-adjustment-status';
import { LoyaltyExportStatus } from '@domain/enums/loyalty-export-status';
import { LoyaltyOutstandingPointsDispositionValues } from '@domain/enums/loyalty-outstanding-points-disposition';
import { LoyaltyProgramStatus, LoyaltyProgramStatusValues } from '@domain/enums/loyalty-program-status';
import {
  LoyaltyProgramVersionStatus,
  LoyaltyProgramVersionStatusValues,
} from '@domain/enums/loyalty-program-version-status';
import { LoyaltyQualificationMetricValues } from '@domain/enums/loyalty-qualification-metric';
import { LoyaltyTierStatus, LoyaltyTierStatusValues } from '@domain/enums/loyalty-tier-status';
import {
  LOYALTY_EXPORT_REPORT_TYPE_VALUES,
  LoyaltyAccount,
  LoyaltyAdjustment,
  LoyaltyProgramVersion,
  LoyaltyTier,
} from '@domain/models/loyalty.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

/**
 * Columns and labels for the loyalty screens.
 *
 * Enum fields on these rows are **integers**, because every list returns raw
 * Eloquent models — the key strings only appear on the hand-built detail
 * payloads, which no table renders.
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

export const programStatusLabels = (i18n: I18nService) =>
  labelMap(i18n, LoyaltyProgramStatusValues, 'loyalty.programStatuses');

export const versionStatusLabels = (i18n: I18nService) =>
  labelMap(i18n, LoyaltyProgramVersionStatusValues, 'loyalty.versionStatuses');

export const tierStatusLabels = (i18n: I18nService) =>
  labelMap(i18n, LoyaltyTierStatusValues, 'loyalty.tierStatuses');

export const accountStatusLabels = (i18n: I18nService) =>
  labelMap(i18n, LoyaltyAccountStatusValues, 'loyalty.accountStatuses');

export const adjustmentStatusLabels = (i18n: I18nService) =>
  labelMap(i18n, LoyaltyAdjustmentStatusValues, 'loyalty.adjustmentStatuses');

export const metricLabels = (i18n: I18nService) =>
  labelMap(i18n, LoyaltyQualificationMetricValues, 'loyalty.metrics');

export const dispositionLabels = (i18n: I18nService) =>
  labelMap(i18n, LoyaltyOutstandingPointsDispositionValues, 'loyalty.dispositions');

export const exportTypeLabels = (i18n: I18nService) =>
  labelMap(i18n, LOYALTY_EXPORT_REPORT_TYPE_VALUES, 'loyalty.exportTypes');

export function exportStatusLabels(i18n: I18nService): Record<string | number, string> {
  return {
    1: i18n.instant('loyalty.exportStatuses.1'),
    2: i18n.instant('loyalty.exportStatuses.2'),
    3: i18n.instant('loyalty.exportStatuses.3'),
    4: i18n.instant('loyalty.exportStatuses.4'),
    5: i18n.instant('loyalty.exportStatuses.5'),
  };
}

// ---------------------------------------------------------------------------
// Variants
// ---------------------------------------------------------------------------

export function accountStatusVariant(status: number | null): StatusChipVariant {
  return statusTone(status, {
    positive: [LoyaltyAccountStatus.ACTIVE],
    pending: [LoyaltyAccountStatus.SUSPENDED],
    inactive: [LoyaltyAccountStatus.CLOSED],
  });
}

/** `pending` is the one waiting on a human, so it is the one that prompts. */
export function adjustmentStatusVariant(status: number | null): StatusChipVariant {
  return statusTone(
    status,
    {
      positive: [LoyaltyAdjustmentStatus.POSTED, LoyaltyAdjustmentStatus.APPROVED],
      negative: [LoyaltyAdjustmentStatus.REJECTED],
      pending: [LoyaltyAdjustmentStatus.PENDING],
      inactive: [LoyaltyAdjustmentStatus.CANCELLED],
    },
    'inactive',
  );
}

export function versionStatusVariant(status: number | null): StatusChipVariant {
  return statusTone(status, {
    positive: [LoyaltyProgramVersionStatus.ACTIVE],
    pending: [LoyaltyProgramVersionStatus.DRAFT],
    inactive: [LoyaltyProgramVersionStatus.RETIRED],
  });
}

/** The async export job's status — `QUEUED`/`PROCESSING` are still in flight. */
export function exportStatusVariant(status: number | null): StatusChipVariant {
  return statusTone(status, {
    positive: [LoyaltyExportStatus.COMPLETED],
    pending: [LoyaltyExportStatus.QUEUED, LoyaltyExportStatus.PROCESSING],
    negative: [LoyaltyExportStatus.FAILED],
    inactive: [LoyaltyExportStatus.EXPIRED],
  });
}

/**
 * `SCHEDULED` reads as pending alongside `DRAFT` — both are "not live yet".
 * `PAUSED` and `WINDING_DOWN` are temporary departures from active rather
 * than a terminal state, so they share the muted `inactive` tone with the
 * fully retired `INACTIVE` case.
 */
export function programStatusVariant(status: number | null): StatusChipVariant {
  return statusTone(status, {
    positive: [LoyaltyProgramStatus.ACTIVE],
    pending: [LoyaltyProgramStatus.DRAFT, LoyaltyProgramStatus.SCHEDULED],
    inactive: [
      LoyaltyProgramStatus.PAUSED,
      LoyaltyProgramStatus.WINDING_DOWN,
      LoyaltyProgramStatus.INACTIVE,
    ],
  });
}

export function tierStatusVariant(status: number | null): StatusChipVariant {
  return status === LoyaltyTierStatus.ACTIVE ? 'success' : 'muted';
}

// ---------------------------------------------------------------------------
// Columns
// ---------------------------------------------------------------------------

export function versionColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<LoyaltyProgramVersion>[] {
  const dash = i18n.instant('loyalty.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      key: 'version_number',
      header: i18n.instant('loyalty.versions.columns.version'),
      cell: (row) => `v${row.version_number}`,
    },
    { key: 'status', header: i18n.instant('loyalty.versions.columns.status') },
    {
      // The two ratios are what the version is actually for.
      key: 'earn',
      header: i18n.instant('loyalty.versions.columns.earn'),
      cell: (row) => `${row.earn_numerator} : ${row.earn_denominator}`,
    },
    {
      key: 'value',
      header: i18n.instant('loyalty.versions.columns.value'),
      cell: (row) => `${row.value_numerator} : ${row.value_denominator}`,
    },
    {
      key: 'expiry_days',
      header: i18n.instant('loyalty.versions.columns.expiry'),
      cell: (row) => row.expiry_days ?? i18n.instant('loyalty.versions.noExpiry'),
      align: 'end',
    },
    {
      key: 'effective_from',
      header: i18n.instant('loyalty.versions.columns.effectiveFrom'),
      cell: (row) => formatBackendUtcDateTime(row.effective_from, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function tierColumns(i18n: I18nService): readonly DataTableColumn<LoyaltyTier>[] {
  const dash = i18n.instant('loyalty.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
      // Keyed on `public_id`: `/loyalty/tiers/:publicId` is `whereUuid`-constrained,
      // so the numeric id would 404. Matches `LoyaltyTierListComponent.editLink`.
      reference: (row) => ({ type: 'loyalty-tier' as const, id: row.public_id }),
    },
    { key: 'code', header: i18n.instant('loyalty.tiers.columns.code') },
    { key: 'status', header: i18n.instant('loyalty.tiers.columns.status') },
    { key: 'metric', header: i18n.instant('loyalty.tiers.columns.metric') },
    {
      key: 'threshold_value',
      header: i18n.instant('loyalty.tiers.columns.threshold'),
      align: 'end',
    },
    {
      key: 'multiplier',
      header: i18n.instant('loyalty.tiers.columns.multiplier'),
      cell: (row) => `${row.earn_multiplier_numerator}×/${row.earn_multiplier_denominator}`,
      align: 'end',
    },
    {
      key: 'sort_order',
      header: i18n.instant('loyalty.tiers.columns.order'),
      cell: (row) => row.sort_order ?? dash,
      align: 'end',
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function accountColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<LoyaltyAccount>[] {
  const dash = i18n.instant('loyalty.emptyValue');

  return [
    {
      reference: (row) => ({ type: 'user' as const, id: row.user_id }),
      key: 'customer',
      header: i18n.instant('loyalty.accounts.columns.customer'),
      cell: (row) => row.user?.name || (row.user_id ? `${i18n.instant('relationships.customer')} #${row.user_id}` : dash),
    },
    { key: 'status', header: i18n.instant('loyalty.accounts.columns.status') },
    {
      key: 'points_balance',
      header: i18n.instant('loyalty.accounts.columns.balance'),
      align: 'end',
    },
    {
      key: 'reserved_points',
      header: i18n.instant('loyalty.accounts.columns.reserved'),
      align: 'end',
    },
    {
      key: 'lifetime_points_earned',
      header: i18n.instant('loyalty.accounts.columns.lifetime'),
      align: 'end',
    },
    {
      // Keyed on the tier's `public_id`, not `row.tier_id`:
      // `/loyalty/tiers/:publicId` is uuid-constrained, so the numeric id would
      // not address the record. A row whose embedded tier arrives without one
      // degrades to the code as plain text.
      key: 'tier',
      header: i18n.instant('loyalty.accounts.columns.tier'),
      cell: (row) => row.tier?.code ?? dash,
      reference: (row) => ({ type: 'loyalty-tier' as const, id: row.tier?.public_id }),
    },
    {
      key: 'last_activity_at',
      header: i18n.instant('loyalty.accounts.columns.lastActivity'),
      cell: (row) => formatBackendUtcDateTime(row.last_activity_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function adjustmentColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<LoyaltyAdjustment>[] {
  const dash = i18n.instant('loyalty.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      // Named `account`, not `customer`: it links to the loyalty account, and
      // the account list's own `customer` column is a `reference` to the user —
      // two different destinations that must not share a key.
      key: 'account',
      header: i18n.instant('loyalty.adjustments.columns.customer'),
      cell: (row) => row.loyalty_account?.user?.name || dash,
    },
    { key: 'points', header: i18n.instant('loyalty.adjustments.columns.points'), align: 'end' },
    { key: 'status', header: i18n.instant('loyalty.adjustments.columns.status') },
    {
      key: 'explanation',
      header: i18n.instant('loyalty.adjustments.columns.explanation'),
      cell: (row) => row.explanation ?? dash,
    },
    {
      key: 'created_at',
      header: i18n.instant('loyalty.adjustments.columns.requestedAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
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
      label: i18n.instant('loyalty.accounts.filters.status'),
      options: LoyaltyAccountStatusValues.map((value) => ({
        label: i18n.instant(`loyalty.accountStatuses.${value}`),
        value,
      })),
    },
  ];
}

export function adjustmentFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('loyalty.adjustments.filters.status'),
      options: LoyaltyAdjustmentStatusValues.map((value) => ({
        label: i18n.instant(`loyalty.adjustmentStatuses.${value}`),
        value,
      })),
    },
  ];
}

/** A signed points value, rendered with an explicit sign so the direction reads. */
export function signedPoints(points: number): string {
  return points > 0 ? `+${points}` : String(points);
}
