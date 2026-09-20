import { I18nService } from '@core/i18n/i18n.service';
import {
  CommissionAdjustmentType,
  CommissionAdjustmentTypeValues,
} from '@domain/enums/commission-adjustment-type';
import { CommissionResolutionSourceValues } from '@domain/enums/commission-resolution-source';
import {
  CommissionRuleStatus,
  CommissionRuleStatusValues,
} from '@domain/enums/commission-rule-status';
import { CommissionRuleTypeValues } from '@domain/enums/commission-rule-type';
import { CommissionStatus, CommissionStatusValues } from '@domain/enums/commission-status';
import {
  CommissionAdjustment,
  CommissionRule,
  OrderItemCommission,
  ruleScopeKind,
} from '@domain/models/commission.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { EntityReference } from '@shared/utils/entity-destinations';
import { statusTone } from '@shared/utils/status-tone';

/**
 * Columns and labels for the commission screens.
 *
 * Every row carries a server-localized `*_label` beside its enum value. The
 * dashboard still renders the **generated** map, so a backend catalogue change
 * cannot make one table read differently from the next.
 */

// ---------------------------------------------------------------------------
// Label maps
// ---------------------------------------------------------------------------

function labelMap(
  i18n: I18nService,
  values: readonly (string | number)[],
  prefix: string,
): Record<string | number, string> {
  return Object.fromEntries(values.map((value) => [value, i18n.instant(`${prefix}.${value}`)]));
}

export const commissionStatusLabels = (i18n: I18nService) =>
  labelMap(i18n, CommissionStatusValues, 'commissions.statuses');

export const ruleStatusLabels = (i18n: I18nService) =>
  labelMap(i18n, CommissionRuleStatusValues, 'commissions.ruleStatuses');

export const ruleTypeLabels = (i18n: I18nService) =>
  labelMap(i18n, CommissionRuleTypeValues, 'commissions.ruleTypes');

export const resolutionSourceLabels = (i18n: I18nService) =>
  labelMap(i18n, CommissionResolutionSourceValues, 'commissions.resolutionSources');

export const adjustmentTypeLabels = (i18n: I18nService) =>
  labelMap(i18n, CommissionAdjustmentTypeValues, 'commissions.adjustmentTypes');

export const scopeKindLabels = (i18n: I18nService) =>
  labelMap(i18n, ['tenant', 'vendor', 'category', 'product'], 'commissions.scopes');

// ---------------------------------------------------------------------------
// Variants
// ---------------------------------------------------------------------------

export function commissionStatusVariant(status: number | null): StatusChipVariant {
  return statusTone(status, {
    positive: [CommissionStatus.SETTLED],
    neutral: [CommissionStatus.AVAILABLE],
    pending: [CommissionStatus.PENDING],
    inactive: [CommissionStatus.REVERSED],
  });
}

export function ruleStatusVariant(status: string | null): StatusChipVariant {
  return status === CommissionRuleStatus.ACTIVE ? 'success' : 'muted';
}

/** Goodwill gives money away; a correction claws it back. Neither is an error. */
export function adjustmentTypeVariant(type: number | null): StatusChipVariant {
  return statusTone(type, {
    pending: [CommissionAdjustmentType.GOODWILL],
    neutral: [CommissionAdjustmentType.CORRECTION, CommissionAdjustmentType.MANUAL],
    // Refund and return are written by the refund pipeline, not here.
    inactive: [CommissionAdjustmentType.REFUND, CommissionAdjustmentType.RETURN],
  });
}

// ---------------------------------------------------------------------------
// Columns
// ---------------------------------------------------------------------------

export function commissionColumns(
  i18n: I18nService,
  locale: string,
  currencyCode: (id: number) => string,
): readonly DataTableColumn<OrderItemCommission>[] {
  const dash = i18n.instant('commissions.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
      reference: (row) => ({ type: 'commission' as const, id: row.id }),
    },
    {
      reference: (row) => ({ type: 'order' as const, id: row.order_id }),
      key: 'order_id',
      header: i18n.instant('commissions.columns.order'),
      cell: (row) => `#${row.order_id}`,
    },
    {
      // Links to the store's vendor association. `/tenant-vendors/:id` takes
      // the **association** id, not the vendor's own — `OrderItemCommissionResource`
      // now exposes it as `tenant_vendor_id`, resolved by a tenant-scoped
      // subquery. It is null when this store has no association row, and
      // `entityCommands` already renders a null id as plain text.
      // `vendor_name` is `whenLoaded`, so keep the id fallback for the label.
      key: 'vendor_id',
      header: i18n.instant('commissions.columns.vendor'),
      cell: (row) => row.vendor_name ?? `#${row.vendor_id}`,
      reference: (row) => ({ type: 'tenant-vendor' as const, id: row.tenant_vendor_id }),
    },
    { key: 'gross_amount', header: i18n.instant('commissions.columns.gross'), align: 'end' },
    {
      key: 'commission_amount',
      header: i18n.instant('commissions.columns.commission'),
      align: 'end',
    },
    {
      key: 'commission_percentage',
      header: i18n.instant('commissions.columns.percentage'),
      cell: (row) => (row.commission_percentage !== null ? `${row.commission_percentage}%` : dash),
      align: 'end',
    },
    {
      key: 'currency_id',
      header: i18n.instant('commissions.columns.currency'),
      cell: (row) => currencyCode(row.currency_id),
    },
    { key: 'status', header: i18n.instant('commissions.columns.status') },
    {
      key: 'created_at',
      header: i18n.instant('commissions.columns.capturedAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

/**
 * The scope cell points at the record the rule is scoped to.
 *
 * A rule carries **at most one** of `vendor_id`, `product_id`, `category_id`;
 * all three null is the tenant-wide default. Only product and category have a
 * detail route on this surface — `/tenant-vendors/{id}` takes the association
 * id, not the vendor's own — so a vendor- or tenant-scoped rule falls through
 * to `category` with a null id, and `app-entity-link` renders the kind label
 * as plain text rather than a dead link.
 */
export function ruleScopeReference(rule: CommissionRule): EntityReference {
  return rule.product_id !== null
    ? { type: 'product', id: rule.product_id }
    : { type: 'category', id: rule.category_id };
}

export function ruleColumns(i18n: I18nService): readonly DataTableColumn<CommissionRule>[] {
  const dash = i18n.instant('commissions.emptyValue');
  const scopes = scopeKindLabels(i18n);

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
      reference: (row) => ({ type: 'commission-rule' as const, id: row.id }),
    },
    {
      // Derived: the API has no field that says which scope column is set.
      key: 'scope',
      header: i18n.instant('commissions.rules.columns.scope'),
      cell: (row) => scopes[ruleScopeKind(row)] ?? dash,
      reference: ruleScopeReference,
    },
    { key: 'type', header: i18n.instant('commissions.rules.columns.type') },
    { key: 'value', header: i18n.instant('commissions.rules.columns.value'), align: 'end' },
    {
      key: 'priority',
      header: i18n.instant('commissions.rules.columns.priority'),
      cell: (row) => row.priority ?? dash,
      align: 'end',
    },
    { key: 'status', header: i18n.instant('commissions.rules.columns.status') },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function adjustmentColumns(
  i18n: I18nService,
  locale: string,
  currencyCode: (id: number) => string,
): readonly DataTableColumn<CommissionAdjustment>[] {
  const dash = i18n.instant('commissions.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      // Linked through `tenant_vendor_id` — see the commission list.
      // `whenLoaded`, so the id is the label fallback.
      key: 'vendor_id',
      header: i18n.instant('commissions.columns.vendor'),
      cell: (row) => row.vendor_name ?? `#${row.vendor_id}`,
      reference: (row) => ({ type: 'tenant-vendor' as const, id: row.tenant_vendor_id }),
    },
    { key: 'type', header: i18n.instant('commissions.adjustments.columns.type') },
    { key: 'amount', header: i18n.instant('commissions.adjustments.columns.amount'), align: 'end' },
    {
      key: 'currency_id',
      header: i18n.instant('commissions.columns.currency'),
      cell: (row) => currencyCode(row.currency_id),
    },
    {
      key: 'reason',
      header: i18n.instant('commissions.adjustments.columns.reason'),
      cell: (row) => row.reason ?? dash,
    },
    {
      key: 'order_id',
      header: i18n.instant('commissions.columns.order'),
      cell: (row) => (row.order_id !== null ? `#${row.order_id}` : dash),
      // Nullable: a manual or goodwill adjustment has no order behind it, and
      // a null id degrades to the dash rather than to a link.
      reference: (row) => ({ type: 'order' as const, id: row.order_id }),
    },
    {
      key: 'created_at',
      header: i18n.instant('commissions.adjustments.columns.recordedAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
  ];
}

// ---------------------------------------------------------------------------
// Filters
// ---------------------------------------------------------------------------

export function commissionFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('commissions.filters.status'),
      options: CommissionStatusValues.map((value) => ({
        label: i18n.instant(`commissions.statuses.${value}`),
        value,
      })),
    },
    {
      // Which layer of the cascade decided this row — the most useful filter
      // when a vendor disputes a rate.
      key: 'resolutionSource',
      label: i18n.instant('commissions.filters.resolutionSource'),
      options: CommissionResolutionSourceValues.map((value) => ({
        label: i18n.instant(`commissions.resolutionSources.${value}`),
        value,
      })),
    },
  ];
}

export function ruleFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('commissions.rules.filters.status'),
      options: CommissionRuleStatusValues.map((value) => ({
        label: i18n.instant(`commissions.ruleStatuses.${value}`),
        value,
      })),
    },
    {
      key: 'type',
      label: i18n.instant('commissions.rules.filters.type'),
      options: CommissionRuleTypeValues.map((value) => ({
        label: i18n.instant(`commissions.ruleTypes.${value}`),
        value,
      })),
    },
  ];
}

export function adjustmentFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'type',
      label: i18n.instant('commissions.adjustments.filters.type'),
      options: CommissionAdjustmentTypeValues.map((value) => ({
        label: i18n.instant(`commissions.adjustmentTypes.${value}`),
        value,
      })),
    },
  ];
}
