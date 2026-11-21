import { I18nService } from '@core/i18n/i18n.service';
import { BannerPlacement, BannerPlacementValues } from '@domain/enums/banner-placement';
import { Banner, BannerPublicationState } from '@domain/models/banner.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import {
  FilterBarSortDefinition,
  FilterDefinition,
  FilterOption,
} from '@shared/components/filter-bar/filter-bar.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';

const BANNER_PLACEMENT_TRANSLATION_KEYS: Readonly<Record<BannerPlacement, string>> = {
  [BannerPlacement.HOMEPAGE_HERO]: 'banners.placement.HOMEPAGE_HERO',
  [BannerPlacement.HOMEPAGE_PROMO]: 'banners.placement.HOMEPAGE_PROMO',
  [BannerPlacement.CATEGORY_TOP]: 'banners.placement.CATEGORY_TOP',
  [BannerPlacement.PRODUCT_PAGE_SIDE]: 'banners.placement.PRODUCT_PAGE_SIDE',
  [BannerPlacement.POPUP]: 'banners.placement.POPUP',
  [BannerPlacement.SIDEBAR_STICKY]: 'banners.placement.SIDEBAR_STICKY',
};

export function bannerStatusLabels(
  i18n: I18nService,
): Record<BannerPublicationState | 0 | 1, string> {
  return {
    0: i18n.instant('status.inactive'),
    1: i18n.instant('status.active'),
    draft: i18n.instant('banners.publication.draft'),
    scheduled: i18n.instant('banners.publication.scheduled'),
    live: i18n.instant('banners.publication.live'),
    ended: i18n.instant('banners.publication.ended'),
    paused: i18n.instant('banners.publication.paused'),
  };
}

/** Localized chips from generated enum values; generated fallback labels stay untouched. */
export function bannerPlacementLabels(i18n: I18nService): Record<BannerPlacement, string> {
  return Object.fromEntries(
    BannerPlacementValues.map((placement) => [
      placement,
      i18n.instant(BANNER_PLACEMENT_TRANSLATION_KEYS[placement]),
    ]),
  ) as Record<BannerPlacement, string>;
}

export function bannerPlacementOptions(i18n: I18nService): readonly FilterOption[] {
  return BannerPlacementValues.map((value) => ({
    value,
    label: i18n.instant(BANNER_PLACEMENT_TRANSLATION_KEYS[value]),
  }));
}

export function bannerTitle(record: Banner, language: 'en' | 'ar'): string | undefined {
  return record.translations?.[language]?.title?.trim()
    || record.translations?.['en']?.title?.trim()
    || record.translations?.['ar']?.title?.trim();
}

export function bannerColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<Banner>[] {
  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    { key: 'image', header: i18n.instant('imagePreview.column') },
    {
      key: 'title',
      header: i18n.instant('banners.columns.title'),
      cell: (row) => bannerTitle(row, i18n.language()),
    },
    {
      key: 'placement',
      header: i18n.instant('banners.columns.placement'),
      cell: (row) => bannerPlacementLabels(i18n)[row.placement],
    },
    {
      key: 'link_url',
      header: i18n.instant('banners.columns.link'),
      cell: (row) => row.link_url,
    },
    {
      key: 'period',
      header: i18n.instant('banners.columns.period'),
      cell: (row) => {
        if (!row.starts_at && !row.ends_at) {
          return i18n.instant('banners.always');
        }
        const start = row.starts_at
          ? formatBackendUtcDateTime(row.starts_at, locale, 'shortDate', '')
          : '…';
        const end = row.ends_at
          ? formatBackendUtcDateTime(row.ends_at, locale, 'shortDate', '')
          : '…';
        return `${start} → ${end}`;
      },
    },
    {
      key: 'sort_order',
      header: i18n.instant('banners.columns.order'),
      align: 'end',
      cell: (row) => row.sort_order ?? i18n.instant('banners.emptyValue'),
    },
    { key: 'is_active', header: i18n.instant('banners.columns.status') },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function bannerFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'placement',
      label: i18n.instant('banners.filters.placement'),
      options: bannerPlacementOptions(i18n),
    },
    {
      key: 'isActive',
      label: i18n.instant('banners.filters.status'),
      options: [
        { label: i18n.instant('status.active'), value: 1 },
        { label: i18n.instant('status.inactive'), value: 0 },
      ],
    },
  ];
}

export function bannerSortDefinition(i18n: I18nService): FilterBarSortDefinition {
  return {
    fieldLabel: i18n.instant('filters.sort.field'),
    directionLabel: i18n.instant('filters.sort.direction'),
    noneLabel: i18n.instant('filters.sort.none'),
    ascendingLabel: i18n.instant('filters.sort.ascending'),
    descendingLabel: i18n.instant('filters.sort.descending'),
    options: [
      { label: i18n.instant('table.columns.id'), value: 'id' },
      { label: i18n.instant('banners.columns.createdAt'), value: 'created_at' },
      { label: i18n.instant('banners.columns.updatedAt'), value: 'updated_at' },
      { label: i18n.instant('banners.columns.order'), value: 'sort_order' },
      { label: i18n.instant('banners.columns.status'), value: 'is_active' },
    ],
  };
}
