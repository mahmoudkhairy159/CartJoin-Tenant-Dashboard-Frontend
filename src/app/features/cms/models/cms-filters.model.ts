import { CmsPageStatus, CmsPageStatusValues } from '@domain/enums/cms-page-status';
import { ContentBlockType, ContentBlockTypeValues } from '@domain/enums/content-block-type';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  stringQueryValue,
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
 * `dateRange` is implemented by every filter class but is not exposed: the
 * shared URL-query pipeline carries scalar filters and there is no shared
 * date-pair control, the same decision the other content features made.
 */
export interface CmsPageFilters {
  search: string;
  status: CmsPageStatus;
}

export const CMS_PAGE_FILTER_SPEC: FilterSpec<CmsPageFilters> = {
  search: stringQueryValue,
  status: intEnumQueryValue(CmsPageStatusValues),
};

export type CmsPageListQuery = ListQuery<CmsPageFilters>;

export interface ContentBlockFilters {
  search: string;
  type: ContentBlockType;
  isActive: 0 | 1;
}

export const CONTENT_BLOCK_FILTER_SPEC: FilterSpec<ContentBlockFilters> = {
  search: stringQueryValue,
  type: intEnumQueryValue(ContentBlockTypeValues),
  isActive: zeroOrOneQueryValue,
};

export type ContentBlockListQuery = ListQuery<ContentBlockFilters>;

/**
 * `location` filters on an exact machine key rather than a fuzzy match, so it
 * is a free-text field rather than a select — the set of locations a storefront
 * renders is not enumerated anywhere on this guard.
 */
export interface NavigationMenuFilters {
  search: string;
  location: string;
  isActive: 0 | 1;
}

export const NAVIGATION_MENU_FILTER_SPEC: FilterSpec<NavigationMenuFilters> = {
  search: stringQueryValue,
  location: stringQueryValue,
  isActive: zeroOrOneQueryValue,
};

export type NavigationMenuListQuery = ListQuery<NavigationMenuFilters>;
