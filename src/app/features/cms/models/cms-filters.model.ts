import { CmsPageStatus, CmsPageStatusValues } from '@domain/enums/cms-page-status';
import { ContentBlockType, ContentBlockTypeValues } from '@domain/enums/content-block-type';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  stringQueryValue,
  twoElementRangeQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * The three `indexFilters()` whitelists, verbatim:
 *
 * - pages: `search`, `status`, `dateRange`
 * - blocks: `search`, `type`, `isActive`, `dateRange`
 * - menus: `search`, `location`, `isActive`, `dateRange`
 *
 * All three controllers append `tenantId` themselves, forced to the acting
 * tenant — so it is absent here, as everywhere on this surface.
 *
 * `dateRange` is `whereBetween('created_at', $dates)` on every one of the three
 * filter classes, and each one returns the builder untouched unless it is given
 * exactly two elements — so the URL carries the pair as one `from,to` scalar
 * and the API service splits it into the query array Laravel reads.
 */
export interface CmsPageFilters {
  search: string;
  status: CmsPageStatus;
  /** `whereBetween('created_at', $dates)` — exactly two elements or ignored. */
  dateRange: readonly [string, string];
}

export const CMS_PAGE_FILTER_SPEC: FilterSpec<CmsPageFilters> = {
  search: stringQueryValue,
  status: intEnumQueryValue(CmsPageStatusValues),
  dateRange: twoElementRangeQueryValue,
};

export type CmsPageListQuery = ListQuery<CmsPageFilters>;

/**
 * `BaseController::indexSortableColumns()` — the base three plus the domain
 * columns that physically exist on `cms_pages`.
 * `title` lives on `cms_page_translations` and is not sortable.
 */
export const CMS_PAGE_SORTABLE_COLUMNS = [
  'id',
  'created_at',
  'updated_at',
  'slug',
  'status',
  'published_at',
  'sort_order',
] as const;

export interface ContentBlockFilters {
  search: string;
  type: ContentBlockType;
  isActive: 0 | 1;
  /** `whereBetween('created_at', $dates)` — exactly two elements or ignored. */
  dateRange: readonly [string, string];
}

export const CONTENT_BLOCK_FILTER_SPEC: FilterSpec<ContentBlockFilters> = {
  search: stringQueryValue,
  type: intEnumQueryValue(ContentBlockTypeValues),
  isActive: zeroOrOneQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type ContentBlockListQuery = ListQuery<ContentBlockFilters>;

/**
 * `BaseController::indexSortableColumns()` — the base three plus the domain
 * columns that physically exist on `content_blocks`.
 * `key` is not in the allowlist.
 */
export const CONTENT_BLOCK_SORTABLE_COLUMNS = [
  'id',
  'created_at',
  'updated_at',
  'type',
  'is_active',
] as const;

/**
 * `location` filters on an exact machine key rather than a fuzzy match, so it
 * is a free-text field rather than a select — the set of locations a storefront
 * renders is not enumerated anywhere on this guard.
 */
export interface NavigationMenuFilters {
  search: string;
  location: string;
  isActive: 0 | 1;
  /** `whereBetween('created_at', $dates)` — exactly two elements or ignored. */
  dateRange: readonly [string, string];
}

export const NAVIGATION_MENU_FILTER_SPEC: FilterSpec<NavigationMenuFilters> = {
  search: stringQueryValue,
  location: stringQueryValue,
  isActive: zeroOrOneQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type NavigationMenuListQuery = ListQuery<NavigationMenuFilters>;

/**
 * `BaseController::indexSortableColumns()` — the base three plus the domain
 * columns that physically exist on `navigation_menus`.
 * `name` lives on `navigation_menu_translations` and `location` is not in the
 * allowlist.
 */
export const NAVIGATION_MENU_SORTABLE_COLUMNS = [
  'id',
  'created_at',
  'updated_at',
  'is_active',
] as const;

/** The page sizes every CMS list offers. */
export const CMS_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
