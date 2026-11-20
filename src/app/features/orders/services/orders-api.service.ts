import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { OrderStatus } from '@domain/enums/order-status';
import { ShippingStatus } from '@domain/enums/shipping-status';
import { ExportJobDispatch, ExportJobStatusResponse } from '@domain/models/export-job.model';
import {
  Order,
  OrderCancelPayload,
  OrderListItem,
  OrderNote,
  OrderNotePayload,
  OrderStatusPayload,
} from '@domain/models/order.model';
import {
  BuyerChangeRequest,
  BuyerChangeReview,
  CreateOrderDraft,
  OrderDraft,
  OrderDraftPage,
} from '../models/order-servicing.models';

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
 * A customer places an order, including when the store prepares a draft for
 * them. Tenant permissions separately govern lifecycle actions, amendments,
 * buyer request review and draft management.
 *
 * Unusually for this API, `index` forwards **the whole query string** into the
 * filter rather than a whitelist, so anything `OrderFilter` implements is
 * reachable. The builder below sends only what that class actually has a method
 * for; a key it does not is ignored rather than erroring, which would make a
 * typo invisible.
 */
@Injectable({ providedIn: 'root' })
export class OrdersApiService {
  retryGiftCardSettlement(id: number, attempts: number, reason: string) {
    return this.api.post<Order>(`orders/${id}/gift-card-settlement/retry`, { expected_attempts: attempts, reason });
  }

  retryWalletSettlement(id: number, attempts: number, reason: string) {
    return this.api.post<Order>(`orders/${id}/wallet-settlement/retry`, {
      expected_attempts: attempts,
      reason,
    });
  }

  private readonly api = inject(ApiClient);

  private readonly resourcePath = 'orders';

  list(query: OrderListQuery = {}): Observable<Paginated<OrderListItem> | undefined> {
    return this.api.get<Paginated<OrderListItem>>(this.resourcePath, {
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

  orderOptions(search?: string, scope: Pick<OrderListQuery, 'vendorId' | 'currencyId'> = {}) {
    return this.list({ search, ...scope }).pipe(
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

  show(id: number, options: OrderWriteOptions = {}): Observable<Order | undefined> {
    return this.api.get<Order>(`${this.resourcePath}/${id}`, options);
  }

  buyerChangeRequests(
    orderId: number,
    page: number,
  ): Observable<Paginated<BuyerChangeRequest> | undefined> {
    return this.api.get<Paginated<BuyerChangeRequest>>(
      `${this.resourcePath}/${orderId}/buyer-change-requests`,
      { params: { page } },
    );
  }

  reviewBuyerChange(
    orderId: number,
    requestId: number,
    review: BuyerChangeReview,
  ): Observable<BuyerChangeRequest | undefined> {
    return this.api.post<BuyerChangeRequest>(
      `${this.resourcePath}/${orderId}/buyer-change-requests/${requestId}/review`,
      review,
    );
  }

  orderDrafts(page: number): Observable<OrderDraftPage | undefined> {
    return this.api.get<OrderDraftPage>('order-drafts', { params: { page } });
  }

  createDraft(input: CreateOrderDraft): Observable<OrderDraft | undefined> {
    return this.api.post<OrderDraft>('order-drafts', input);
  }

  revokeDraft(id: string): Observable<OrderDraft | undefined> {
    return this.api.post<OrderDraft>(`order-drafts/${encodeURIComponent(id)}/revoke`);
  }

  confirmation(id: number): Observable<Blob> {
    return this.api.getBlob(`${this.resourcePath}/${id}/confirmation`);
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

  startExport(
    query: OrderListQuery,
    selectedIds: readonly number[] = [],
  ): Observable<ExportJobDispatch | undefined> {
    const { page: _page, ...filters } = query;
    return this.api
      .post<ExportJobStatusResponse>('orders/exports', {
        ...filters,
        ...(selectedIds.length ? { selected_ids: selectedIds } : {}),
        request_key: globalThis.crypto.randomUUID(),
      })
      .pipe(
        map(
          (job) =>
            job && { job_id: job.job_id, status: job.status, estimated_count: selectedIds.length },
        ),
      );
  }

  exportStatus(id: string): Observable<ExportJobStatusResponse | undefined> {
    return this.api.get<ExportJobStatusResponse>(`orders/exports/${encodeURIComponent(id)}`);
  }

  downloadExport(id: string): Observable<Blob> {
    return this.api.getBlob(`orders/exports/${encodeURIComponent(id)}/download`);
  }
}
