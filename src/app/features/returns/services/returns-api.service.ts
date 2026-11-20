import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { ReturnRefundMethod } from '@domain/enums/return-refund-method';
import { ReturnStatus } from '@domain/enums/return-status';
import {
  OrderReturn,
  ReturnApprovePayload,
  ReturnMarkReceivedPayload,
  ReturnPolicy,
  ReturnRefundPayload,
  ReturnRejectPayload,
  ReturnUpdatePayload,
} from '@domain/models/order-return.model';

export interface ReturnWriteOptions {
  context?: HttpContext;
}

export interface ReturnListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  status?: ReturnStatus;
  orderId?: number;
  userId?: number;
  refundMethod?: ReturnRefundMethod;
}

export interface BostaReturnPickup {
  available: boolean;
  operational?: boolean;
  status: 'queued' | 'submitting' | 'booked' | 'review' | 'closed' | null;
  revision?: number;
  can_recover?: boolean;
  can_withdraw?: boolean;
  needs_attention?: boolean;
  manual_allowed?: boolean;
  has_unresolved_pickup?: boolean;
  tracking_number?: string | null;
  carrier_state?: number | null;
  exception_code?: number | null;
  observed_at?: string | null;
}

/**
 * Returns, from `Modules/OrderReturn/routes/tenant-api.php`.
 *
 * **The status is never sent.** Each step is its own route with its own
 * permission key, and the resulting status is a consequence of the step:
 * approve, reject, mark-received, restock, refund. `PUT /returns/{id}` accepts
 * notes and declares `status` as `prohibited`, so a payload carrying one is
 * rejected rather than ignored.
 *
 * Unlike orders, this index **does** honour `per_page` — the controller reads
 * it explicitly and passes it through.
 *
 * Every step answers with the full return, items and history loaded, so no
 * refetch is needed after one.
 */
@Injectable({ providedIn: 'root' })
export class ReturnsApiService {
  private readonly api = inject(ApiClient);

  private readonly resourcePath = 'returns';

  list(query: ReturnListQuery = {}): Observable<Paginated<OrderReturn> | undefined> {
    return this.api.get<Paginated<OrderReturn>>(this.resourcePath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        status: query.status,
        orderId: query.orderId,
        userId: query.userId,
        refundMethod: query.refundMethod,
      }),
    });
  }

  /** Loads `items`, `shipments` and `statusHistory`; the index carries none. */
  show(id: number): Observable<OrderReturn | undefined> {
    return this.api.get<OrderReturn>(`${this.resourcePath}/${id}`);
  }

  /** Notes only. Sending a status is a 422, not a silent drop. */
  update(
    id: number,
    payload: ReturnUpdatePayload,
    options: ReturnWriteOptions = {},
  ): Observable<OrderReturn | undefined> {
    return this.api.put<OrderReturn>(`${this.resourcePath}/${id}`, payload, options);
  }

  approve(
    id: number,
    payload: ReturnApprovePayload = {},
    options: ReturnWriteOptions = {},
  ): Observable<OrderReturn | undefined> {
    return this.api.post<OrderReturn>(`${this.resourcePath}/${id}/approve`, payload, options);
  }

  /** The reason is required here, unlike the optional comment on approve. */
  reject(
    id: number,
    payload: ReturnRejectPayload,
    options: ReturnWriteOptions = {},
  ): Observable<OrderReturn | undefined> {
    return this.api.post<OrderReturn>(`${this.resourcePath}/${id}/reject`, payload, options);
  }

  /**
   * The inspection step: how many of each line came back, in what condition,
   * and whether it goes back into stock.
   */
  markReceived(
    id: number,
    payload: ReturnMarkReceivedPayload,
    options: ReturnWriteOptions = {},
  ): Observable<OrderReturn | undefined> {
    return this.api.post<OrderReturn>(`${this.resourcePath}/${id}/mark-received`, payload, options);
  }

  restock(
    id: number,
    options: ReturnWriteOptions = {},
    locations: { return_item_id: number; location_id: number }[] = [],
  ): Observable<OrderReturn | undefined> {
    return this.api.post<OrderReturn>(`${this.resourcePath}/${id}/restock`, locations.length ? { locations } : {}, options);
  }

  cancel(id: number, reason: string, options: ReturnWriteOptions = {}): Observable<OrderReturn | undefined> {
    return this.api.post<OrderReturn>(`${this.resourcePath}/${id}/cancel`, { reason }, options);
  }

  closeMissingShipment(
    id: number,
    shipmentId: number,
    reason: string,
    options: ReturnWriteOptions = {},
  ): Observable<OrderReturn | undefined> {
    return this.api.post<OrderReturn>(
      `${this.resourcePath}/${id}/shipments/${shipmentId}/close-missing`, { reason }, options,
    );
  }

  withdrawBostaPickup(id: number, options: ReturnWriteOptions = {}): Observable<BostaReturnPickup | undefined> {
    return this.api.post<BostaReturnPickup>(`${this.resourcePath}/${id}/bosta-pickup/withdraw`, {}, options);
  }

  /**
   * Issues the refund.
   *
   * Only the method is chosen — `amount` is `prohibited` and the figure is
   * computed server-side. A method whose feature is not enabled for the store
   * answers **503**, which is an availability problem rather than a validation
   * one and needs its own message.
   */
  refund(
    id: number,
    payload: ReturnRefundPayload,
    options: ReturnWriteOptions = {},
  ): Observable<OrderReturn | undefined> {
    return this.api.post<OrderReturn>(`${this.resourcePath}/${id}/refund`, payload, options);
  }

  reconcileRefund(id: number, refundId: number, reason: string, options: ReturnWriteOptions = {}) {
    return this.api.post<OrderReturn>(
      `${this.resourcePath}/${id}/reconcile-refund`, { refund_id: refundId, reason }, options,
    );
  }

  exchange(id: number, reason: string, options: ReturnWriteOptions = {}): Observable<OrderReturn | undefined> {
    return this.api.post<OrderReturn>(`${this.resourcePath}/${id}/exchange`, { reason }, options);
  }

  bostaPickup(id: number): Observable<BostaReturnPickup | undefined> {
    return this.api.get<BostaReturnPickup>(`${this.resourcePath}/${id}/bosta-pickup`);
  }

  queueBostaPickup(id: number, options: ReturnWriteOptions = {}): Observable<BostaReturnPickup | undefined> {
    return this.api.post<BostaReturnPickup>(`${this.resourcePath}/${id}/bosta-pickup`, {}, options);
  }

  recoverBostaPickup(
    id: number,
    trackingNumber: string,
    revision: number,
    options: ReturnWriteOptions = {},
  ): Observable<BostaReturnPickup | undefined> {
    return this.api.post<BostaReturnPickup>(
      `${this.resourcePath}/${id}/bosta-pickup/recover`,
      { tracking_number: trackingNumber, revision },
      options,
    );
  }

  /**
   * `GET /return-policy` — the store's return window, in days.
   *
   * Read-only despite its `return_policy.manage` key: no write route exists.
   */
  policy(options: ReturnWriteOptions = {}): Observable<ReturnPolicy | undefined> {
    return this.api.get<ReturnPolicy>('return-policy', options);
  }
}
