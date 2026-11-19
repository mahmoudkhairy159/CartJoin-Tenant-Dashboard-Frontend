import { I18nService } from '@core/i18n/i18n.service';
import {
  CouponRedemptionStatus,
  CouponRedemptionStatusValues,
} from '@domain/enums/coupon-redemption-status';
import { CouponType, CouponTypeValues } from '@domain/enums/coupon-type';
import { CouponListItem, CouponRedemption } from '@domain/models/coupon.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import {
  FilterBarSortDefinition,
  FilterDefinition,
  FilterOption,
} from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { formatDateRange } from '@shared/utils/date-range';
import { statusTone } from '@shared/utils/status-tone';

/**
 * Columns and filters for the coupon list and its redemptions tab.
 *
 * `type_label` and `status_label` arrive resolved in the request's locale, but
 * the generated maps are what render — the label is a fallback for a row whose
 * enum value predates the current catalogue.
 */

function yesNoOptions(i18n: I18nService): readonly FilterOption[] {
  return [
    { label: i18n.instant('coupons.yes'), value: 1 },
    { label: i18n.instant('coupons.no'), value: 0 },
  ];
}

export function couponColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<CouponListItem>[] {
  const dash = i18n.instant('coupons.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
      reference: (row) => ({ type: 'coupon' as const, id: row.id }),
    },
    { key: 'code', header: i18n.instant('coupons.columns.code') },
    {
      key: 'name',
      header: i18n.instant('coupons.columns.name'),
      cell: (row) => row.name ?? dash,
    },
    { key: 'type', header: i18n.instant('coupons.columns.type') },
    { key: 'value', header: i18n.instant('coupons.columns.value'), align: 'end' },
    { key: 'usage', header: i18n.instant('coupons.columns.usage'), align: 'end' },
    { key: 'window', header: i18n.instant('coupons.columns.window') },
    { key: 'is_active', header: i18n.instant('coupons.columns.status') },
    {
      key: 'created_at',
      header: i18n.instant('coupons.columns.createdAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function couponFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'type',
      label: i18n.instant('coupons.filters.type'),
      options: CouponTypeValues.map((value) => ({
        label: i18n.instant(`coupons.types.${value}`),
        value,
      })),
    },
    {
      key: 'isActive',
      label: i18n.instant('coupons.filters.isActive'),
      options: [
        { label: i18n.instant('status.active'), value: 1 },
        { label: i18n.instant('status.inactive'), value: 0 },
      ],
    },
    {
      // Not the same question as `isActive`: this one also requires the
      // start/end window to contain now.
      key: 'active',
      label: i18n.instant('coupons.filters.active'),
      options: [
        { label: i18n.instant('coupons.liveNow.yes'), value: 1 },
        { label: i18n.instant('coupons.liveNow.no'), value: 0 },
      ],
    },
    {
      key: 'firstOrderOnly',
      label: i18n.instant('coupons.filters.firstOrderOnly'),
      options: yesNoOptions(i18n),
    },
  ];
}

/** Only columns `BaseController` will sort by — see `COUPON_SORTABLE_COLUMNS`. */
export function couponSort(i18n: I18nService): FilterBarSortDefinition {
  return {
    fieldLabel: i18n.instant('filters.sort.field'),
    directionLabel: i18n.instant('filters.sort.direction'),
    noneLabel: i18n.instant('filters.sort.none'),
    ascendingLabel: i18n.instant('filters.sort.ascending'),
    descendingLabel: i18n.instant('filters.sort.descending'),
    options: [
      { label: i18n.instant('table.columns.id'), value: 'id' },
      { label: i18n.instant('coupons.columns.createdAt'), value: 'created_at' },
      { label: i18n.instant('coupons.columns.updatedAt'), value: 'updated_at' },
      { label: i18n.instant('coupons.columns.code'), value: 'code' },
      { label: i18n.instant('coupons.columns.type'), value: 'type' },
      { label: i18n.instant('coupons.columns.value'), value: 'value' },
      { label: i18n.instant('coupons.columns.status'), value: 'is_active' },
    ],
  };
}

export function couponTypeLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    CouponTypeValues.map((value) => [value, i18n.instant(`coupons.types.${value}`)]),
  );
}

/** Free shipping reads as the most generous offer, so it is the one that stands out. */
export function couponTypeVariant(type: CouponType | null): StatusChipVariant {
  return type === CouponType.FREE_SHIPPING ? 'success' : 'neutral';
}

export function couponStatusLabels(i18n: I18nService): Record<string, string> {
  return {
    true: i18n.instant('status.active'),
    false: i18n.instant('status.inactive'),
  };
}

/**
 * How much of the coupon is left, as text.
 *
 * `usage_limit_global` is nullable and null means unlimited — which is not the
 * same as zero, so it is never rendered as a number.
 */
export function usageLabel(i18n: I18nService, coupon: CouponListItem): string {
  return coupon.usage_limit_global === null
    ? i18n.instant('coupons.usage.unlimited', { used: coupon.used_count })
    : i18n.instant('coupons.usage.limited', {
        used: coupon.used_count,
        limit: coupon.usage_limit_global,
      });
}

/**
 * The validity window, as text. Both ends are nullable and an open end means
 * "no bound on that side" rather than a date this client should invent.
 */
export function windowLabel(i18n: I18nService, locale: string, coupon: CouponListItem): string {
  const from = coupon.starts_at
    ? formatBackendUtcDateTime(coupon.starts_at, locale, 'd MMM y', '')
    : '';
  const to = coupon.ends_at ? formatBackendUtcDateTime(coupon.ends_at, locale, 'd MMM y', '') : '';

  if (!from && !to) {
    return i18n.instant('coupons.window.always');
  }
  if (from && to) {
    return formatDateRange(coupon.starts_at, coupon.ends_at, locale);
  }
  return from
    ? i18n.instant('coupons.window.from', { from })
    : i18n.instant('coupons.window.until', { to });
}

// ---------------------------------------------------------------------------
// Redemptions
// ---------------------------------------------------------------------------

export function redemptionColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<CouponRedemption>[] {
  const dash = i18n.instant('coupons.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      reference: (row) => row.invoice_id
        ? { type: 'invoice', id: row.invoice_id }
        : { type: 'order', id: row.order_id },
      key: 'order_id',
      header: i18n.instant('couponRedemptions.columns.purchase'),
      cell: (row) => {
        if (row.invoice_id) {
          return i18n.instant('couponRedemptions.invoiceReference', { id: row.invoice_id });
        }
        return row.order_id ? (row.order_number || `#${row.order_id}`) : dash;
      },
    },
    {
      reference: (row) => ({ type: 'user' as const, id: row.user_id }),
      key: 'user_id',
      header: i18n.instant('couponRedemptions.columns.customer'),
      cell: (row) => (row.user_id ? (row.user_name || `#${row.user_id}`) : dash),
    },
    {
      key: 'discount_amount',
      header: i18n.instant('couponRedemptions.columns.discount'),
      align: 'end',
    },
    { key: 'status', header: i18n.instant('couponRedemptions.columns.status') },
    {
      key: 'created_at',
      header: i18n.instant('couponRedemptions.columns.redeemedAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    {
      key: 'confirmed_at',
      header: i18n.instant('couponRedemptions.columns.confirmedOrReleasedAt'),
      cell: (row) => formatBackendUtcDateTime(row.released_at ?? row.confirmed_at ?? null, locale, 'medium', dash),
    },
  ];
}

export function redemptionFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('couponRedemptions.filters.status'),
      options: CouponRedemptionStatusValues.map((value) => ({
        label: i18n.instant(`couponRedemptions.statuses.${value}`),
        value,
      })),
    },
  ];
}

export function redemptionStatusLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    CouponRedemptionStatusValues.map((value) => [
      value,
      i18n.instant(`couponRedemptions.statuses.${value}`),
    ]),
  );
}

/**
 * `released` means the hold was given back — the coupon was not ultimately
 * used — so it reads as neutral rather than as a success or a failure.
 */
export function redemptionStatusVariant(status: CouponRedemptionStatus | null): StatusChipVariant {
  return statusTone(status, {
    pending: [CouponRedemptionStatus.PENDING],
    inactive: [CouponRedemptionStatus.RELEASED],
    neutral: [CouponRedemptionStatus.CONFIRMED],
  });
}
