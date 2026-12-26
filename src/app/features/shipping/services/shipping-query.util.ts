import { QueryParamValue } from '@core/api/query-params.util';
import {
  ShipmentPageQuery,
  ShippingMethodPageQuery,
  ShippingRatePageQuery,
  ShippingZonePageQuery,
} from '../models/shipping-filters.model';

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
