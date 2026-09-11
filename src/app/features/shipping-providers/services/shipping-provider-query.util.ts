import { QueryParamValue } from '@core/api/query-params.util';
import {
  ProviderRateQuotePageQuery,
  TenantShippingProviderPageQuery,
} from '../models/shipping-provider-filters.model';

/** Both provider endpoints hardcode `paginate(15)`; see `shipping-query.util`. */
export const SHIPPING_PROVIDER_PAGE_SIZE = 15;

export function tenantShippingProviderListParams(
  query: TenantShippingProviderPageQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    search: query.search,
    isActive: query.isActive,
  };
}

export function providerRateQuoteListParams(
  query: ProviderRateQuotePageQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    search: query.search,
    providerId: query.providerId,
  };
}
