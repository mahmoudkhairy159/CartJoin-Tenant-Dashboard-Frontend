import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';
import { BannerPlacement } from '@domain/enums/banner-placement';

/**
 * The scalar keys `BannerController::indexFilters()` whitelists: `search`
 * (base), `isActive`, `tenantId`, `placement`. `dateRange` stays unexposed
 * (same shared-control decision as every earlier feature).
 */
export interface BannerFilters {
  isActive: 0 | 1;
  placement: BannerPlacement;
}

export const bannerPlacementQueryValue = (raw: unknown): BannerPlacement | undefined => {
  const parsed = positiveIntegerQueryValue(raw);
  return (BannerPlacementValues as readonly unknown[]).includes(parsed)
    ? (parsed as BannerPlacement)
    : undefined;
};

const BannerPlacementValues: readonly BannerPlacement[] = [
  BannerPlacement.HOMEPAGE_HERO,
  BannerPlacement.HOMEPAGE_PROMO,
  BannerPlacement.CATEGORY_TOP,
  BannerPlacement.PRODUCT_PAGE_SIDE,
  BannerPlacement.POPUP,
  BannerPlacement.SIDEBAR_STICKY,
];

export const BANNER_FILTER_SPEC: FilterSpec<BannerFilters> = {
  isActive: zeroOrOneQueryValue,
  placement: bannerPlacementQueryValue,
};

export type BannerListQuery = ListQuery<BannerFilters>;

/**
 * `BaseController::indexSortableColumns()` — the base three plus the domain
 * columns that physically exist on `banners` (`sort_order`, `is_active`).
 * `title` lives on `banner_translations` and is not sortable.
 */
export const BANNER_SORTABLE_COLUMNS = [
  'id',
  'created_at',
  'updated_at',
  'sort_order',
  'is_active',
] as const;
