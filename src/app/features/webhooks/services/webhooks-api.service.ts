import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import {
  Webhook,
  WebhookCreatePayload,
  WebhookDelivery,
  WebhookUpdatePayload,
  WebhookWithSecret,
  WebhookEventCatalog,
  WebhookMetrics,
  WebhookRecoveryEntry,
} from '@domain/models/webhook.model';
import { WebhookDeliveryListQuery, WebhookListQuery } from '../models/webhook-filters.model';

export interface WebhookWriteOptions {
  context?: HttpContext;
}

/**
 * Webhooks and their deliveries, from `Modules/Webhook/routes/tenant-api.php`.
 *
 * Ten routes, and four of them behave unlike anything else on this surface:
 *
 * - **`POST /webhooks` and `POST /{id}/rotate-secret` answer
 *   `{webhook, secret}`.** The plaintext secret appears nowhere else — not on
 *   `show`, not on `index` — so a caller that does not capture it here cannot
 *   recover it without rotating again.
 * - **`POST /{id}/test` and `POST /deliveries/{delivery}/retry` answer 202**
 *   with the delivery row, not with a result: the send is queued, so the
 *   outcome only shows up on a later read.
 * - **A delivery is addressed by its `public_id`** — the opaque string the
 *   resource returns as `id`.
 * - **A refused retry is a 404**, not a 409: `retryForTenant` returns `null`
 *   for a delivery that is not replayable *and* for one that does not exist,
 *   and the controller maps both to "not found".
 *
 * Deliberately not a `CrudApiService`: the paths are nested, the create and
 * rotate responses are wrapped, and there is no toggle, export or
 * `list-dropdown` to inherit.
 */
@Injectable({ providedIn: 'root' })
export class WebhooksApiService {
  private readonly api = inject(ApiClient);

  listRecords(query: WebhookListQuery = {}): Observable<Paginated<Webhook> | undefined> {
    return this.api.get<Paginated<Webhook>>('webhooks', {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        isActive: query.isActive,
        blocked: query.blocked,
        disabled: query.disabled,
        event: query.event,
      }),
    });
  }

  showRecord(id: number): Observable<Webhook | undefined> {
    return this.api.get<Webhook>(`webhooks/${id}`);
  }

  /**
   * Creates the subscription **and returns its signing secret**, once. The
   * caller is responsible for showing it before it is gone.
   */
  createRecord(
    payload: WebhookCreatePayload,
    options: WebhookWriteOptions = {},
  ): Observable<WebhookWithSecret | undefined> {
    return this.api.post<WebhookWithSecret>('webhooks', payload, options);
  }

  updateRecord(
    id: number,
    payload: WebhookUpdatePayload,
    options: WebhookWriteOptions = {},
  ): Observable<Webhook | undefined> {
    return this.api.put<Webhook>(`webhooks/${id}`, payload, options);
  }

  destroyRecord(id: number): Observable<void | undefined> {
    return this.api.delete<void>(`webhooks/${id}`);
  }

  /**
   * Issues a new secret and invalidates the old one immediately.
   *
   * Gated on `webhooks.update`, not on a key of its own — and the request
   * marks `secret` `prohibited`, so the new value is chosen server-side.
   */
  rotateSecret(
    id: number,
    options: WebhookWriteOptions = {},
    overlapHours = 0,
  ): Observable<WebhookWithSecret | undefined> {
    return this.api.post<WebhookWithSecret>(
      `webhooks/${id}/rotate-secret`,
      overlapHours > 0 ? { overlap_hours: overlapHours } : undefined,
      options,
    );
  }

  revokePreviousSecret(id: number): Observable<Webhook | undefined> {
    return this.api.delete<Webhook>(`webhooks/${id}/previous-secret`);
  }

  /** Queues a test payload; answers 202 with the queued delivery. */
  sendTest(id: number, options: WebhookWriteOptions = {}, event?: string): Observable<WebhookDelivery | undefined> {
    return this.api.post<WebhookDelivery>(`webhooks/${id}/test`, event ? { event } : undefined, options);
  }

  reconciliation(page = 1, perPage = 15): Observable<Paginated<WebhookRecoveryEntry> | undefined> {
    return this.api.get<Paginated<WebhookRecoveryEntry>>('webhooks/reconciliation', { params: toQueryParams({ page, per_page: perPage }) });
  }

  eventCatalog(): Observable<WebhookEventCatalog | undefined> {
    return this.api.get<WebhookEventCatalog>('webhooks/events');
  }

  deliveryMetrics(webhookId: number): Observable<WebhookMetrics | undefined> {
    return this.api.get<WebhookMetrics>(`webhooks/${webhookId}/delivery-metrics`);
  }

  listDeliveries(
    webhookId: number,
    query: WebhookDeliveryListQuery = {},
  ): Observable<Paginated<WebhookDelivery> | undefined> {
    return this.api.get<Paginated<WebhookDelivery>>(`webhooks/${webhookId}/deliveries`, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        // The name, which is what the resource serialises back.
        status: query.status,
        eventType: query.eventType,
      }),
    });
  }

  /** The only read that loads a delivery's attempts. */
  showDelivery(webhookId: number, deliveryId: string): Observable<WebhookDelivery | undefined> {
    return this.api.get<WebhookDelivery>(`webhooks/${webhookId}/deliveries/${deliveryId}`);
  }

  /**
   * Queues a manual replay. 202 with the delivery as it stands — the new
   * attempt is not in it yet, so a caller that wants the outcome re-reads.
   */
  retryDelivery(
    webhookId: number,
    deliveryId: string,
    options: WebhookWriteOptions = {},
  ): Observable<WebhookDelivery | undefined> {
    return this.api.post<WebhookDelivery>(
      `webhooks/${webhookId}/deliveries/${deliveryId}/retry`,
      undefined,
      options,
    );
  }
}
