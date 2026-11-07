import { I18nService } from '@core/i18n/i18n.service';
import { PayoutStatus, PayoutStatusValues } from '@domain/enums/payout-status';
import { SettlementCadenceValues } from '@domain/enums/settlement-cadence';
import { SettlementStatus, SettlementStatusValues } from '@domain/enums/settlement-status';
import { Payout, Settlement, SettlementSetting } from '@domain/models/settlement.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

/**
 * Columns and labels for the settlement, payout and settings screens.
 *
 * Rows carry a server-localized `*_label` beside each enum value; the
 * dashboard renders the **generated** map so one screen cannot read
 * differently from the next.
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

export const settlementStatusLabels = (i18n: I18nService) =>
  labelMap(i18n, SettlementStatusValues, 'settlements.statuses');

export const payoutStatusLabels = (i18n: I18nService) =>
  labelMap(i18n, PayoutStatusValues, 'settlements.payoutStatuses');

export const cadenceLabels = (i18n: I18nService) =>
  labelMap(i18n, SettlementCadenceValues, 'settlements.cadences');

// ---------------------------------------------------------------------------
// Variants
// ---------------------------------------------------------------------------

export function settlementStatusVariant(status: number | null): StatusChipVariant {
  return statusTone(status, {
    positive: [SettlementStatus.PAID],
    pending: [SettlementStatus.CLOSED, SettlementStatus.GENERATING],
    negative: [SettlementStatus.DISPUTED, SettlementStatus.FAILED],
    neutral: [SettlementStatus.APPROVED, SettlementStatus.PAYOUT_PENDING],
  });
}

export function payoutStatusVariant(status: number | null): StatusChipVariant {
  return statusTone(status, {
    positive: [PayoutStatus.PAID],
    pending: [PayoutStatus.PENDING, PayoutStatus.HELD],
    negative: [PayoutStatus.FAILED],
    neutral: [PayoutStatus.PROCESSING],
    // CANCELLED fell to the switch's `default: return 'muted'` — listed explicitly
    // here since statusTone's implicit fallback is 'neutral', not 'muted'.
    inactive: [PayoutStatus.CANCELLED],
  });
}

// ---------------------------------------------------------------------------
// Columns
// ---------------------------------------------------------------------------

export function settlementColumns(
  i18n: I18nService,
  locale: string,
  currencyCode: (id: number) => string,
): readonly DataTableColumn<Settlement>[] {
  const dash = i18n.instant('settlements.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
      reference: (row) => ({ type: 'settlement' as const, id: row.id }),
    },
    {
      key: 'settlement_number',
      header: i18n.instant('settlements.columns.number'),
      cell: (row) => row.settlement_number ?? `#${row.id}`,
    },
    {
      // Links to the store's vendor association. `/tenant-vendors/:id` takes
      // the `tenant_vendors` row id, not the vendor's own — `SettlementResource`
      // now exposes it as `tenant_vendor_id`, resolved by a tenant-scoped
      // subquery. It is null when this store has no association row, and
      // `entityCommands` already renders a null id as plain text.
      // `vendor_name` is `whenLoaded`, so keep the id fallback for the label.
      key: 'vendor_id',
      header: i18n.instant('settlements.columns.vendor'),
      cell: (row) => row.vendor_name || `${i18n.instant('relationships.vendor')} #${row.vendor_id}`,
      reference: (row) => ({ type: 'tenant-vendor' as const, id: row.tenant_vendor_id }),
    },
    {
      key: 'period',
      header: i18n.instant('settlements.columns.period'),
      cell: (row) =>
        `${formatBackendUtcDateTime(row.period_start, locale, 'short', dash)} – ${formatBackendUtcDateTime(row.period_end, locale, 'short', dash)}`,
    },
    { key: 'gross_amount', header: i18n.instant('settlements.columns.gross'), align: 'end' },
    {
      key: 'commission_amount',
      header: i18n.instant('settlements.columns.commission'),
      align: 'end',
    },
    { key: 'net_amount', header: i18n.instant('settlements.columns.net'), align: 'end' },
    {
      key: 'currency_id',
      header: i18n.instant('settlements.columns.currency'),
      cell: (row) => currencyCode(row.currency_id),
    },
    { key: 'status', header: i18n.instant('settlements.columns.status') },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function payoutColumns(
  i18n: I18nService,
  locale: string,
  currencyCode: (id: number) => string,
): readonly DataTableColumn<Payout>[] {
  const dash = i18n.instant('settlements.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
      reference: (row) => ({ type: 'payout' as const, id: row.id }),
    },
    {
      key: 'payout_number',
      header: i18n.instant('settlements.payouts.columns.number'),
      cell: (row) => row.payout_number ?? `#${row.id}`,
    },
    {
      // Linked through `tenant_vendor_id` — see the settlement list.
      // `whenLoaded`, so the id stays as the label fallback.
      key: 'vendor_id',
      header: i18n.instant('settlements.columns.vendor'),
      cell: (row) => row.vendor_name || `${i18n.instant('relationships.vendor')} #${row.vendor_id}`,
      reference: (row) => ({ type: 'tenant-vendor' as const, id: row.tenant_vendor_id }),
    },
    { key: 'amount', header: i18n.instant('settlements.payouts.columns.amount'), align: 'end' },
    {
      key: 'currency_id',
      header: i18n.instant('settlements.columns.currency'),
      cell: (row) => currencyCode(row.currency_id),
    },
    { key: 'status', header: i18n.instant('settlements.columns.status') },
    {
      key: 'transfer_reference',
      header: i18n.instant('settlements.payouts.columns.reference'),
      cell: (row) => row.transfer_reference ?? dash,
    },
    {
      key: 'created_at',
      header: i18n.instant('settlements.payouts.columns.createdAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function settingColumns(
  i18n: I18nService,
  currencyCode: (id: number) => string,
): readonly DataTableColumn<SettlementSetting>[] {
  const dash = i18n.instant('settlements.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
      // Keyed by **vendor** id — `/settlement-settings/:vendorId`; the row's own
      // id is never a path segment. Matches `SettlementSettingListComponent.editLink`.
      reference: (row) => ({ type: 'settlement-setting' as const, id: row.vendor_id }),
    },
    {
      // Linked through `tenant_vendor_id` — see the settlement list. Note this
      // is a different destination from the row's own `id` column above, which
      // opens the setting editor keyed by vendor id.
      // `whenLoaded`, so the id stays as the label fallback.
      key: 'vendor_id',
      header: i18n.instant('settlements.columns.vendor'),
      cell: (row) => row.vendor_name || `${i18n.instant('relationships.vendor')} #${row.vendor_id}`,
      reference: (row) => ({ type: 'tenant-vendor' as const, id: row.tenant_vendor_id }),
    },
    { key: 'cadence', header: i18n.instant('settlements.settings.columns.cadence') },
    {
      key: 'closing_day',
      header: i18n.instant('settlements.settings.columns.closingDay'),
      cell: (row) => row.closing_day ?? dash,
      align: 'end',
    },
    {
      key: 'payout_delay_days',
      header: i18n.instant('settlements.settings.columns.delay'),
      cell: (row) => row.payout_delay_days ?? dash,
      align: 'end',
    },
    {
      key: 'minimum_payout_amount',
      header: i18n.instant('settlements.settings.columns.minimum'),
      align: 'end',
    },
    {
      key: 'currency_id',
      header: i18n.instant('settlements.columns.currency'),
      cell: (row) => currencyCode(row.currency_id),
    },
    { key: 'is_enabled', header: i18n.instant('settlements.settings.columns.enabled') },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

// ---------------------------------------------------------------------------
// Filters
// ---------------------------------------------------------------------------

export function settlementFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('settlements.filters.status'),
      options: SettlementStatusValues.map((value) => ({
        label: i18n.instant(`settlements.statuses.${value}`),
        value,
      })),
    },
  ];
}

export function payoutFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('settlements.payouts.filters.status'),
      options: PayoutStatusValues.map((value) => ({
        label: i18n.instant(`settlements.payoutStatuses.${value}`),
        value,
      })),
    },
    {
      // Transfers stuck in processing — the triage view a finance admin needs
      // when a bank run half-failed.
      key: 'staleProcessing',
      label: i18n.instant('settlements.payouts.filters.stale'),
      options: [24, 48, 72].map((hours) => ({
        label: i18n.instant('settlements.payouts.filters.staleOption', { hours }),
        value: hours,
      })),
    },
    {
      key: 'paidMissingEvidence',
      label: i18n.instant('settlements.payouts.filters.missingEvidence'),
      options: [{ label: i18n.instant('settlements.payouts.filters.missingOnly'), value: 1 }],
    },
  ];
}

export function settingFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'cadence',
      label: i18n.instant('settlements.settings.filters.cadence'),
      options: SettlementCadenceValues.map((value) => ({
        label: i18n.instant(`settlements.cadences.${value}`),
        value,
      })),
    },
    {
      key: 'isEnabled',
      label: i18n.instant('settlements.settings.filters.enabled'),
      options: [
        { label: i18n.instant('status.active'), value: 1 },
        { label: i18n.instant('status.inactive'), value: 0 },
      ],
    },
  ];
}
