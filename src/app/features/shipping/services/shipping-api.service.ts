import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  Shipment,
  ShipmentDeliveryExceptionAction,
  ShipmentEvent,
  ShipmentEventPayload,
  ShipmentTrackingPayload,
  ShipmentUpdatePayload,
  ShippingMethod,
  ShippingMethodPayload,
  ShippingRate,
  ShippingRatePayload,
  ShippingZone,
  ShippingZonePayload,
} from '@domain/models/shipping.model';
import {
  ShipmentPageQuery,
  ShippingMethodPageQuery,
  ShippingRatePageQuery,
  ShippingZonePageQuery,
} from '../models/shipping-filters.model';
import {
  shipmentListParams,
  shippingMethodListParams,
  shippingRateListParams,
  shippingZoneListParams,
} from './shipping-query.util';

export interface ShipmentCosts {
  buyer_shipping_charges: {
    buyer_shipping_quote_total: string | null;
    order_shipping_total: string;
    order_shipping_before_discount: string;
    shipping_discount_total: string;
  } | null;
  carrier_quotes: { id: number; provider_id: number; provider_name: string | null; currency: string | null; amount: string; is_expired: boolean }[];
  bosta_statement_totals: {
    currency: string;
    type: 'fee' | 'adjustment' | 'collection' | 'transfer';
    amount: string;
  }[] | null;
}

export interface ShippingWriteOptions {
  context?: HttpContext;
}

/**
 * Zones, methods, rates and shipments, from
 * `Modules/Shipping/routes/tenant-api.php`.
 *
 * Three route-file facts this service exists to encode:
 *
 * - **Children are created under their parent and maintained flat.**
 *   `createMethod` posts to `shipping/zones/{zone}/methods` while
 *   `updateMethod` puts to `shipping/methods/{method}`; rates mirror it. There
 *   is no route that reparents either, so the parent is fixed at creation.
 * - **Zone paths are `shipping/zones`, not `shipping-zones`.** The route names
 *   are `shipping-zones.*` but the URLs sit under a `shipping/` prefix. Route
 *   names are not paths — the file is the authority.
 * - **Writes answer with a message, not the record** (except `addEvent`), so
 *   the mutation methods are typed `void` and callers that need the saved row
 *   re-read it.
 *
 * `listForZone` / `listForMethod` are deliberately not wrapped: both are
 * ungated, and using the gated flat indexes with `shippingZoneId` /
 * `shippingMethodId` keeps what a screen shows in step with what the role
 * holds. See `shipping.permissions.ts`.
 */
@Injectable({ providedIn: 'root' })
export class ShippingApiService {
  private readonly api = inject(ApiClient);

  private readonly zonesPath = 'shipping/zones';
  private readonly methodsPath = 'shipping/methods';
  private readonly ratesPath = 'shipping/rates';
  private readonly shipmentsPath = 'shipments';

  // ------------------------------------------------------------------
  // Zones
  // ------------------------------------------------------------------

  listZones(query: ShippingZonePageQuery = {}): Observable<Paginated<ShippingZone> | undefined> {
    return this.api.get<Paginated<ShippingZone>>(this.zonesPath, {
      params: toQueryParams(shippingZoneListParams(query)),
    });
  }

  showZone(id: number): Observable<ShippingZone | undefined> {
    return this.api.get<ShippingZone>(`${this.zonesPath}/${id}`);
  }

  createZone(
    payload: ShippingZonePayload,
    options: ShippingWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.post<void>(this.zonesPath, payload, options);
  }

  updateZone(
    id: number,
    payload: ShippingZonePayload,
    options: ShippingWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.put<void>(`${this.zonesPath}/${id}`, payload, options);
  }

  destroyZone(id: number): Observable<void | undefined> {
    return this.api.delete<void>(`${this.zonesPath}/${id}`);
  }

  /** Zone picker feed. There is no `list-dropdown` route, so the index is it. */
  zoneOptions(query: { search?: string } = {}): Observable<Paginated<DropdownOption> | undefined> {
    return this.listZones({ search: query.search }).pipe(map(toZoneOptions));
  }

  // ------------------------------------------------------------------
  // Methods
  // ------------------------------------------------------------------

  listMethods(
    query: ShippingMethodPageQuery = {},
  ): Observable<Paginated<ShippingMethod> | undefined> {
    return this.api.get<Paginated<ShippingMethod>>(this.methodsPath, {
      params: toQueryParams(shippingMethodListParams(query)),
    });
  }

  showMethod(id: number): Observable<ShippingMethod | undefined> {
    return this.api.get<ShippingMethod>(`${this.methodsPath}/${id}`);
  }

  /** Created **under its zone**; the zone can never be changed afterwards. */
  createMethod(
    zoneId: number,
    payload: ShippingMethodPayload,
    options: ShippingWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.post<void>(`${this.zonesPath}/${zoneId}/methods`, payload, options);
  }

  updateMethod(
    id: number,
    payload: ShippingMethodPayload,
    options: ShippingWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.put<void>(`${this.methodsPath}/${id}`, payload, options);
  }

  destroyMethod(id: number): Observable<void | undefined> {
    return this.api.delete<void>(`${this.methodsPath}/${id}`);
  }

  /** Method picker feed, optionally narrowed to one zone. */
  methodOptions(
    query: { search?: string; shippingZoneId?: number } = {},
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.listMethods({
      search: query.search,
      shippingZoneId: query.shippingZoneId,
    }).pipe(map(toMethodOptions));
  }

  // ------------------------------------------------------------------
  // Rates
  // ------------------------------------------------------------------

  listRates(query: ShippingRatePageQuery = {}): Observable<Paginated<ShippingRate> | undefined> {
    return this.api.get<Paginated<ShippingRate>>(this.ratesPath, {
      params: toQueryParams(shippingRateListParams(query)),
    });
  }

  showRate(id: number): Observable<ShippingRate | undefined> {
    return this.api.get<ShippingRate>(`${this.ratesPath}/${id}`);
  }

  /** Created **under its method**; the method can never be changed afterwards. */
  createRate(
    methodId: number,
    payload: ShippingRatePayload,
    options: ShippingWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.post<void>(`${this.methodsPath}/${methodId}/rates`, payload, options);
  }

  updateRate(
    id: number,
    payload: ShippingRatePayload,
    options: ShippingWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.put<void>(`${this.ratesPath}/${id}`, payload, options);
  }

  destroyRate(id: number): Observable<void | undefined> {
    return this.api.delete<void>(`${this.ratesPath}/${id}`);
  }

  // ------------------------------------------------------------------
  // Shipments — no create, no destroy
  // ------------------------------------------------------------------

  listShipments(query: ShipmentPageQuery = {}): Observable<Paginated<Shipment> | undefined> {
    return this.api.get<Paginated<Shipment>>(this.shipmentsPath, {
      params: toQueryParams(shipmentListParams(query)),
    });
  }

  shipmentOptions(search?: string) {
    return this.listShipments({ search }).pipe(
      map(
        (page) =>
          page && {
            ...page,
            items: page.items.map(({ id, tracking_number, order }) => ({
              id,
              name: tracking_number || [order?.order_number, '#' + id].filter(Boolean).join(' · '),
            })),
          },
      ),
    );
  }

  shipmentCosts(id: number, options: ShippingWriteOptions = {}) {
    return this.api.get<ShipmentCosts>(`${this.shipmentsPath}/${id}/shipping-costs`, options);
  }

  recordDeliveryException(id: number, payload: {
    action: ShipmentDeliveryExceptionAction;
    reason: string;
    exception_id?: number;
    follow_up_at?: string;
    idempotency_key: string;
  }, options: ShippingWriteOptions = {}) {
    return this.api.post<Shipment>(`${this.shipmentsPath}/${id}/delivery-exceptions`, payload, options);
  }

  showShipment(id: number): Observable<Shipment | undefined> {
    return this.api.get<Shipment>(`${this.shipmentsPath}/${id}`);
  }

  /** Status and carrier fields together — gated by `shipments.update`. */
  updateShipment(
    id: number,
    payload: ShipmentUpdatePayload,
    options: ShippingWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.put<void>(`${this.shipmentsPath}/${id}`, payload, options);
  }

  /**
   * Carrier reference only, on its own route and its own permission
   * (`shipments.tracking`) — a role may record a tracking number without being
   * able to move the shipment's status.
   */
  addTracking(
    id: number,
    payload: ShipmentTrackingPayload,
    options: ShippingWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.post<void>(`${this.shipmentsPath}/${id}/tracking`, payload, options);
  }

  /** The one write on this module that answers with the record it created. */
  addEvent(
    id: number,
    payload: ShipmentEventPayload,
    options: ShippingWriteOptions = {},
  ): Observable<ShipmentEvent | undefined> {
    return this.api.post<ShipmentEvent>(`${this.shipmentsPath}/${id}/events`, payload, options);
  }
}

function toZoneOptions(
  page: Paginated<ShippingZone> | undefined,
): Paginated<DropdownOption> | undefined {
  return page
    ? { ...page, items: page.items.map((zone) => ({ id: zone.id, name: zone.name })) }
    : undefined;
}

/**
 * A method's name is not unique across zones — "Standard" may exist in every
 * one — so the picker qualifies it with the zone whenever the API loaded it.
 */
function toMethodOptions(
  page: Paginated<ShippingMethod> | undefined,
): Paginated<DropdownOption> | undefined {
  return page
    ? {
        ...page,
        items: page.items.map((method) => ({
          id: method.id,
          name: method.shipping_zone
            ? `${method.name} — ${method.shipping_zone.name}`
            : method.name,
        })),
      }
    : undefined;
}
