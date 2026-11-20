import { QueryParamValue } from '@core/api/query-params.util';
import {
  ShipmentPageQuery,
  ShippingMethodPageQuery,
  ShippingRatePageQuery,
  ShippingZonePageQuery,
} from '../models/shipping-filters.model';

/**
 * ⚠️ **All four shipping endpoints hardcode `paginate(15)`.**
 *
 * None of the `listForTenant` methods reads `per_page` or `perPage`, so the
 * page size cannot be changed from here — the same situation as the orders
 * list. `page` *is* honoured (Laravel's paginator reads it directly), so the
 * pager still works; only the size selector would be a lie, and the screens
 * therefore do not offer one.
 */
export const SHIPPING_PAGE_SIZE = 15;

export function shippingZoneListParams(
  query: ShippingZonePageQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    search: query.search,
    isActive: query.isActive,
  };
}

export function shippingMethodListParams(
  query: ShippingMethodPageQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    search: query.search,
    type: query.type,
    isActive: query.isActive,
    shippingZoneId: query.shippingZoneId,
  };
}

export function shippingRateListParams(
  query: ShippingRatePageQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    search: query.search,
    isFree: query.isFree,
    shippingMethodId: query.shippingMethodId,
  };
}

export function shipmentListParams(query: ShipmentPageQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    search: query.search,
    status: query.status,
    attentionOnly: query.attentionOnly,
    orderId: query.orderId,
  };
}
