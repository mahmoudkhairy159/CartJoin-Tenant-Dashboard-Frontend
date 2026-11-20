import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { newIdempotencyKey } from '@shared/utils/idempotency';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { PaymentGatewayProvider } from '@domain/enums/payment-gateway-provider';
import { PaymentPaymentStatus } from '@domain/enums/payment-payment-status';
import { RefundStatus } from '@domain/enums/refund-status';
import {
  Payment,
  PaymentGateway,
  PaymentGatewayCreatePayload,
  PaymentGatewayUpdatePayload,
  PaymentRejectPayload,
  Refund,
  RefundCreatePayload,
  RefundPreview,
  RefundPreviewPayload,
  RefundSettlePayload,
  RefundWithdrawPayload,
} from '@domain/models/payment.model';

export interface PaymentWriteOptions {
  context?: HttpContext;
}

export interface PaymentListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  status?: PaymentPaymentStatus | string;
  provider?: PaymentGatewayProvider | string;
  orderId?: number;
  paymentId?: number;
}

export interface PaymentGatewayListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  provider?: PaymentGatewayProvider;
  isActive?: 0 | 1;
}

export interface RefundListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  status?: RefundStatus;
  orderId?: number;
}

/**
 * Payments, the gateways that take them, and refunds — three resources across
 * two backend modules, kept together because they are one subject.
 *
 * What the store can and cannot do here is unusually narrow:
 *
 * - **Payments are read-only apart from manual capture.** A bank transfer whose
 *   proof a human has to check can be approved or rejected; nothing else about
 *   a payment can be changed.
 * - **Gateway credentials are write-only.** `config` goes up and never comes
 *   back — the resource exposes `has_config` and nothing more.
 * - **Refunds are created against an order**, not against the refunds
 *   collection, and one request can produce several legs.
 */
@Injectable({ providedIn: 'root' })
export class PaymentsApiService {
  private readonly api = inject(ApiClient);

  private readonly paymentsPath = 'payments';
  private readonly gatewaysPath = 'payment-gateways';
  private readonly refundsPath = 'refunds';

  // ------------------------------------------------------------------
  // Payments
  // ------------------------------------------------------------------

  listPayments(query: PaymentListQuery = {}): Observable<Paginated<Payment> | undefined> {
    return this.api.get<Paginated<Payment>>(this.paymentsPath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        status: query.status,
        provider: query.provider,
        orderId: query.orderId,
        paymentId: query.paymentId,
      }),
    });
  }

  showPayment(id: number): Observable<Payment | undefined> {
    return this.api.get<Payment>(`${this.paymentsPath}/${id}`);
  }

  /**
   * The bank-transfer proof, as a blob.
   *
   * ⚠️ **This route streams a file, not JSON.** `proof_path` is hidden on the
   * model and never serialized, so this is the only way to see the receipt.
   *
   * It must be **fetched, not linked**: this API authenticates with a bearer
   * token added by an interceptor, so pointing a browser tab or an `<img src>`
   * at the URL would arrive without the header and 401. The caller turns the
   * blob into an object URL.
   *
   * Gated on `payments.capture.confirm` — the approval key — rather than
   * `payments.show`, so seeing the evidence and acting on it are one grant.
   */
  proof(id: number): Observable<Blob> {
    return this.api.getBlob(`${this.paymentsPath}/${id}/proof`);
  }

  /** Takes no body: the approval carries no arguments. */
  approvePayment(id: number, options: PaymentWriteOptions = {}): Observable<Payment | undefined> {
    return this.api.post<Payment>(`${this.paymentsPath}/${id}/approve`, {}, options);
  }

  rejectPayment(
    id: number,
    payload: PaymentRejectPayload,
    options: PaymentWriteOptions = {},
  ): Observable<Payment | undefined> {
    return this.api.post<Payment>(`${this.paymentsPath}/${id}/reject`, payload, options);
  }

  // ------------------------------------------------------------------
  // Gateways
  // ------------------------------------------------------------------

  listGateways(
    query: PaymentGatewayListQuery = {},
  ): Observable<Paginated<PaymentGateway> | undefined> {
    return this.api.get<Paginated<PaymentGateway>>(this.gatewaysPath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        provider: query.provider,
        isActive: query.isActive,
      }),
    });
  }

  showGateway(id: number): Observable<PaymentGateway | undefined> {
    return this.api.get<PaymentGateway>(`${this.gatewaysPath}/${id}`);
  }

  /** One per provider per store; a duplicate is a 422 from `withValidator`. */
  createGateway(
    payload: PaymentGatewayCreatePayload,
    options: PaymentWriteOptions = {},
  ): Observable<PaymentGateway | undefined> {
    return this.api.post<PaymentGateway>(this.gatewaysPath, payload, options);
  }

  /**
   * ⚠️ **Never send `provider`.** It is immutable after creation, and
   * `withValidator` adds an error for the key's mere presence — resending the
   * current value is still a 422.
   */
  updateGateway(
    id: number,
    payload: PaymentGatewayUpdatePayload,
    options: PaymentWriteOptions = {},
  ): Observable<PaymentGateway | undefined> {
    const { provider: _provider, ...safe } = payload as PaymentGatewayUpdatePayload & {
      provider?: unknown;
    };
    return this.api.put<PaymentGateway>(`${this.gatewaysPath}/${id}`, safe, options);
  }

  destroyGateway(id: number): Observable<void | undefined> {
    return this.api.delete<void>(`${this.gatewaysPath}/${id}`);
  }

  // ------------------------------------------------------------------
  // Refunds
  // ------------------------------------------------------------------

  listRefunds(query: RefundListQuery = {}): Observable<Paginated<Refund> | undefined> {
    return this.api.get<Paginated<Refund>>(this.refundsPath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        status: query.status,
        orderId: query.orderId,
      }),
    });
  }

  showRefund(id: number): Observable<Refund | undefined> {
    return this.api.get<Refund>(`${this.refundsPath}/${id}`);
  }

  /**
   * What a refund would do, without doing it.
   *
   * Gated on `refunds.show` rather than `refunds.create`, so a role that can
   * look but not act can still answer "how much is left on this order".
   */
  previewRefund(
    orderId: number,
    payload: RefundPreviewPayload,
    options: PaymentWriteOptions = {},
  ): Observable<RefundPreview | undefined> {
    return this.api.post<RefundPreview>(`orders/${orderId}/refunds/preview`, payload, options);
  }

  /**
   * Issues the refund. Answers **201 with an array of legs**, not one refund:
   * money that came in through several payments goes back the same way.
   *
   * An `idempotency_key` is generated when the caller does not supply one, so a
   * double submission returns the original legs instead of refunding twice.
   *
   * A method the store has not enabled answers **503**.
   */
  createRefund(
    orderId: number,
    payload: RefundCreatePayload,
    options: PaymentWriteOptions = {},
  ): Observable<Refund[] | undefined> {
    return this.api.post<Refund[]>(
      `orders/${orderId}/refunds`,
      { ...payload, idempotency_key: payload.idempotency_key ?? newIdempotencyKey() },
      options,
    );
  }

  /**
   * Confirms that a manually-settled refund actually moved.
   *
   * Only valid from `manual_pending`: the service locks the row and re-checks,
   * so a refund the gateway settled in the meantime is rejected rather than
   * double-counted.
   *
   * ⚠️ **The settlement reference is required** (max 255). An attached proof
   * file (pdf/jpg/png, ≤5 MB) switches the request to `multipart/form-data` —
   * the browser sets the boundary header, so no explicit Content-Type is sent.
   * When the settler is the refund's initiator and lacks `refunds.self-settle`
   * the backend answers **403 with a message**, which the callers surface
   * instead of treating it as a session problem.
   */
  settleRefund(
    id: number,
    payload: RefundSettlePayload,
    options: PaymentWriteOptions = {},
  ): Observable<Refund | undefined> {
    if (!payload.proof) {
      return this.api.post<Refund>(
        `${this.refundsPath}/${id}/settle`,
        {
          settlement_reference: payload.settlement_reference,
          comment: payload.comment ?? null,
        },
        options,
      );
    }

    const form = new FormData();
    form.set('settlement_reference', payload.settlement_reference);
    if (payload.comment) {
      form.set('comment', payload.comment);
    }
    form.set('proof', payload.proof);
    return this.api.post<Refund>(`${this.refundsPath}/${id}/settle`, form, options);
  }

  /**
   * Asks the gateway to re-check a **pending** online refund. Answers with the
   * refund, possibly having moved to a new status — the caller re-renders
   * whatever comes back rather than assuming a transition.
   */
  verifyRefund(id: number, options: PaymentWriteOptions = {}): Observable<Refund | undefined> {
    return this.api.post<Refund>(`${this.refundsPath}/${id}/verify`, {}, options);
  }

  /** Abandons a manual refund. Also only valid from `manual_pending`. */
  withdrawRefund(
    id: number,
    payload: RefundWithdrawPayload,
    options: PaymentWriteOptions = {},
  ): Observable<Refund | undefined> {
    return this.api.post<Refund>(`${this.refundsPath}/${id}/withdraw`, payload, options);
  }
}

// Re-exported so this feature's existing imports keep working; the generator
// itself is shared, because gift cards need the same token.
export { newIdempotencyKey };
