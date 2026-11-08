import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { OrderStatus } from '@domain/enums/order-status';
import { ShippingStatus } from '@domain/enums/shipping-status';
import {
  Order,
  OrderCancelPayload,
  OrderNote,
  OrderNotePayload,
  OrderStatusPayload,
} from '@domain/models/order.model';

export interface OrderWriteOptions {
  context?: HttpContext;
}

export interface OrderListQuery {
  page?: number;
  search?: string;
  status?: OrderStatus;
  paymentStatus?: OrderPaymentStatus;
  shippingStatus?: ShippingStatus;
  userId?: number;
  vendorId?: number;
  currencyId?: number;
  couponId?: number;
}

/**
 * ⚠️ **The page size is fixed at 15 and cannot be changed.**
 *
 * `OrderController::index` calls `listForTenant($tenantId, $filters)` without a
 * page size, and the service's parameter defaults to 15. `per_page` does reach
 * the filter array — the controller forwards `$request->query()` wholesale —
 * but `OrderFilter` has no `perPage` method, so EloquentFilter ignores it.
 *
 * Sending one would therefore be silently useless, and offering a page-size
 * selector would be a control that does nothing.
 */
export const ORDER_PAGE_SIZE = 15;

/**
 * Orders, from `Modules/Order/routes/tenant-api.php`.
 *
 * The store cannot create, edit or delete an order — a customer places it.
 * What it can do is move the order through its lifecycle, cancel it, and
 * annotate it. Three verbs, three permission keys.
 *
 * Unusually for this API, `index` forwards **the whole query string** into the
 * filter rather than a whitelist, so anything `OrderFilter` implements is
 * reachable. The builder below sends only what that class actually has a method
 * for; a key it does not is ignored rather than erroring, which would make a
 * typo invisible.
 */
@Injectable({ providedIn: 'root' })
export class OrdersApiService {
  private readonly api = inject(ApiClient);

  private readonly resourcePath = 'orders';

  list(query: OrderListQuery = {}): Observable<Paginated<Order> | undefined> {
    return this.api.get<Paginated<Order>>(this.resourcePath, {
      params: toQueryParams({
        page: query.page,
        search: query.search,
        status: query.status,
        paymentStatus: query.paymentStatus,
        shippingStatus: query.shippingStatus,
        userId: query.userId,
        vendorId: query.vendorId,
        currencyId: query.currencyId,
        couponId: query.couponId,
      }),
    });
  }

  orderOptions(search?: string) {
    return this.list({ search }).pipe(
      map(
        (page) =>
          page && {
            ...page,
            items: page.items.map(({ id, order_number }) => ({
              id,
              name: order_number || '#' + id,
            })),
          },
      ),
    );
  }

  show(id: number): Observable<Order | undefined> {
    return this.api.get<Order>(`${this.resourcePath}/${id}`);
  }

  /**
   * Moves the order along its lifecycle.
   *
   * An illegal move throws `InvalidOrderStatusTransitionException` server-side.
   * `ORDER_TRANSITIONS` in the model mirrors the map so only legal moves are
   * offered, but a concurrent writer can still make one stale between the page
   * loading and the button being pressed.
   *
   * Answers with the updated order, so no refetch is needed.
   */
  updateStatus(
    id: number,
    payload: OrderStatusPayload,
    options: OrderWriteOptions = {},
  ): Observable<Order | undefined> {
    return this.api.put<Order>(`${this.resourcePath}/${id}/status`, payload, options);
  }

  /**
   * Cancels the order.
   *
   * A separate route with its own key, but it runs through the same state
   * machine, so it only works from pending, confirmed or processing. The field
   * is `reason` here and `comment` on the status route; both end up in the same
   * column on the history row.
   */
  cancel(
    id: number,
    payload: OrderCancelPayload = {},
    options: OrderWriteOptions = {},
  ): Observable<Order | undefined> {
    return this.api.post<Order>(`${this.resourcePath}/${id}/cancel`, payload, options);
  }

  /** Answers **201** with the note itself, not the order. */
  addNote(
    id: number,
    payload: OrderNotePayload,
    options: OrderWriteOptions = {},
  ): Observable<OrderNote | undefined> {
    return this.api.post<OrderNote>(`${this.resourcePath}/${id}/notes`, payload, options);
  }

  /**
   * ⚠️ **Not wired up.** `GET /orders/export` is gated on `orders.export` and
   * answers `{ job_id }`, but `OrderService::export()` only writes a log line
   * and returns a fresh UUID — the job it documents is commented out, and there
   * are no status or download routes to follow the id with.
   *
   * So the call succeeds and produces nothing. No export control is rendered on
   * the orders screen, and this method exists to say why rather than to be
   * called. Remove the throw once the backend ships the job and the two
   * polling routes.
   */
  startExport(): never {
    throw new Error(
      'GET /orders/export is a backend stub: it logs, returns a UUID, and produces no file.',
    );
  }
}
