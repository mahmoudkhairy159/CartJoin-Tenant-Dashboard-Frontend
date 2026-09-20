import { SeoRedirectType, SeoRedirectTypeValues } from '@domain/enums/seo-redirect-type';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  stringQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * `SeoRedirectController::index` forwards `$request->query()` to
 * `listRedirects`, so whatever the repository's filter reads is reachable.
 *
 * Only these three are offered: `search` over the paths, the redirect type,
 * and the active flag. Nothing here is sortable — the list has its own fixed
 * order.
 */
export interface SeoRedirectFilters {
  search: string;
  type: SeoRedirectType;
  isActive: 0 | 1;
}

export const SEO_REDIRECT_FILTER_SPEC: FilterSpec<SeoRedirectFilters> = {
  search: stringQueryValue,
  type: intEnumQueryValue(SeoRedirectTypeValues),
  isActive: zeroOrOneQueryValue,
};

export type SeoRedirectListQuery = ListQuery<SeoRedirectFilters>;

/** The page sizes every SEO list offers. */
export const SEO_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
