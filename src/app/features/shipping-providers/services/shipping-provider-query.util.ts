import { QueryParamValue } from '@core/api/query-params.util';
import {
  ProviderRateQuotePageQuery,
  TenantShippingProviderPageQuery,
} from '../models/shipping-provider-filters.model';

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
