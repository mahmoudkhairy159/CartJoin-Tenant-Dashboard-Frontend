import { I18nService } from '@core/i18n/i18n.service';
import { PriceList, PriceListAudience, PriceListEffectiveState, UserGroup } from '@domain/models/price-list.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';

/** A group id, resolved to its name where the group list is available. */
type GroupLabelFn = (id: number | null | undefined) => string | null;

// ---------------------------------------------------------------------------
// Price lists
// ---------------------------------------------------------------------------

export function priceListColumns(
  i18n: I18nService,
  locale: string,
  resolveGroup: GroupLabelFn,
): readonly DataTableColumn<PriceList>[] {
  const dash = i18n.instant('priceLists.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
      reference: (row) => ({ type: 'price-list' as const, id: row.id }),
    },
    {
      key: 'name',
      header: i18n.instant('priceLists.columns.name'),
      // The name is the better link target than the bare id beside it; both
      // resolve to the same record, through the shared mechanism.
      reference: (row) => ({ type: 'price-list' as const, id: row.id }),
    },
    {
      // `currency_code` is loaded on show only, so the list falls back to the id.
      key: 'currency',
      header: i18n.instant('priceLists.columns.currency'),
      cell: (row) => row.currency_code || `#${row.currency_id}`,
    },
    {
      reference: (row) => ({
        type: 'user-group' as const,
        id: row.audience_type === PriceListAudience.CustomerGroup ? row.user_group_id : null,
      }),
      key: 'user_group_id',
      header: i18n.instant('priceLists.columns.audience'),
      cell: (row) => audienceLabel(row, i18n, resolveGroup),
    },
    {
      key: 'priority',
      header: i18n.instant('priceLists.columns.priority'),
      align: 'end',
      cell: (row) => priorityLabel(row, i18n),
    },
    { key: 'items_count', header: i18n.instant('priceLists.columns.items'), align: 'end' },
    { key: 'window', header: i18n.instant('priceLists.columns.window') },
    { key: 'is_active', header: i18n.instant('priceLists.columns.status') },
    {
      key: 'created_at',
      header: i18n.instant('priceLists.columns.createdAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function priceListFilters(
  i18n: I18nService,
  groupSource: EntitySelectSource,
  currencySource: EntitySelectSource,
): readonly FilterDefinition[] {
  return [
    {
      kind: 'entity',
      key: 'userGroupId',
      label: i18n.instant('priceLists.filters.audience'),
      source: groupSource,
    },
    {
      kind: 'entity',
      key: 'currencyId',
      label: i18n.instant('priceLists.filters.currency'),
      source: currencySource,
    },
    {
      key: 'isActive',
      label: i18n.instant('priceLists.filters.status'),
      options: [
        { label: i18n.instant('priceLists.states.enabled'), value: 1 },
        { label: i18n.instant('priceLists.states.disabled'), value: 0 },
      ],
    },
  ];
}

export function audienceLabel(
  list: PriceList,
  i18n: I18nService,
  resolveGroup?: GroupLabelFn,
): string {
  if (list.audience_type === PriceListAudience.TenantWide) {
    return i18n.instant('priceLists.audience.everyone');
  }
  if (list.audience_type === PriceListAudience.CustomerGroup && list.user_group_id !== null) {
    return list.user_group_name || resolveGroup?.(list.user_group_id) || `#${list.user_group_id}`;
  }
  return i18n.instant('priceLists.states.review_required');
}

export function effectiveStatusLabels(i18n: I18nService): Record<PriceListEffectiveState, string> {
  return {
    review_required: i18n.instant('priceLists.states.review_required'),
    disabled: i18n.instant('priceLists.states.disabled'),
    scheduled: i18n.instant('priceLists.states.scheduled'),
    live: i18n.instant('priceLists.states.live'),
    expired: i18n.instant('priceLists.states.expired'),
  };
}

export function effectiveState(list: PriceList): PriceListEffectiveState {
  return list.effective_state ?? 'review_required';
}

export function priorityLabel(list: PriceList, i18n: I18nService): string {
  return list.priority_selection_enabled
    ? String(list.priority)
    : i18n.instant('priceLists.prioritySaved', { priority: list.priority });
}

export function effectiveStatusVariant(list: PriceList): StatusChipVariant {
  switch (effectiveState(list)) {
    case 'live':
      return 'success';
    case 'scheduled':
      return 'info';
    case 'review_required':
      return 'warning';
    default:
      return 'muted';
  }
}

/**
 * When a list is in force, as one cell.
 *
 * Both ends are nullable and mean different things: no start is "already in
 * effect", no end is "until further notice".
 */
export function validityLabel(list: PriceList, i18n: I18nService, locale: string): string {
  const dash = i18n.instant('priceLists.emptyValue');
  const from = list.valid_from
    ? formatBackendUtcDateTime(list.valid_from.slice(0, 10), locale, 'mediumDate', dash)
    : null;
  const to = list.valid_to
    ? formatBackendUtcDateTime(list.valid_to.slice(0, 10), locale, 'mediumDate', dash)
    : null;

  if (!from && !to) {
    return i18n.instant('priceLists.window.always');
  }
  if (from && !to) {
    return i18n.instant('priceLists.window.from', { date: from });
  }
  if (!from && to) {
    return i18n.instant('priceLists.window.until', { date: to });
  }
  return i18n.instant('priceLists.window.between', { from, to });
}

// ---------------------------------------------------------------------------
// User groups
// ---------------------------------------------------------------------------

export function userGroupColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<UserGroup>[] {
  const dash = i18n.instant('userGroups.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      key: 'name',
      header: i18n.instant('userGroups.columns.name'),
      // The group's own page, through the shared mechanism rather than a
      // hand-rolled routerLink in the cell template.
      reference: (row) => ({ type: 'user-group' as const, id: row.id }),
    },
    {
      key: 'description',
      header: i18n.instant('userGroups.columns.description'),
      cell: (row) => row.description ?? dash,
    },
    { key: 'member_count', header: i18n.instant('userGroups.columns.members'), align: 'end' },
    { key: 'is_default', header: i18n.instant('userGroups.columns.default') },
    {
      key: 'created_at',
      header: i18n.instant('userGroups.columns.createdAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function userGroupFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'isDefault',
      label: i18n.instant('userGroups.filters.default'),
      options: [
        { label: i18n.instant('userGroups.default.yes'), value: 1 },
        { label: i18n.instant('userGroups.default.no'), value: 0 },
      ],
    },
  ];
}

export function defaultGroupLabels(i18n: I18nService): Record<string, string> {
  return {
    true: i18n.instant('userGroups.default.yes'),
    false: i18n.instant('userGroups.default.no'),
  };
}
