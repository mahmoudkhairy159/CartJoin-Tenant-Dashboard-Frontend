import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { SupportTicket, SupportTicketUpdatePayload } from '@domain/models/support-ticket.model';
import { rangeQueryParams } from '@shared/utils/list-query';
import {
  SUPPORT_TICKET_SORTABLE_COLUMNS,
  SupportTicketListQuery,
} from '../models/support-ticket-filters.model';

export interface SupportTicketWriteOptions {
  context?: HttpContext;
}

/**
 * Support tickets, from `Modules/SupportTicket/routes/tenant-api.php` — four
 * registrations, **three operations**:
 *
 * ```php
 * GET   /support-tickets          index
 * GET   /support-tickets/{id}     show
 * PUT   /support-tickets/{id}     update
 * PATCH /support-tickets/{id}     update   // same method, same FormRequest
 * ```
 *
 * `PUT` and `PATCH` point at the same controller method and the same request,
 * every rule of which is `sometimes` — so the two verbs behave identically and
 * both are partial updates. This service uses `PUT`, the named route.
 *
 * Deliberately **not** a `CrudApiService`: there is no create, no delete, no
 * toggle, no `list-dropdown`, and — unlike the platform admin surface — **no
 * export**. Extending the base class would expose a dozen methods with no
 * route behind them.
 */
@Injectable({ providedIn: 'root' })
export class SupportTicketsApiService {
  private readonly api = inject(ApiClient);

  listRecords(
    query: SupportTicketListQuery = {},
  ): Observable<Paginated<SupportTicket> | undefined> {
    return this.api.get<Paginated<SupportTicket>>('support-tickets', {
      params: toQueryParams(listParams(query)),
    });
  }

  /**
   * The only route that loads the creator and the reviewer.
   *
   * It also eager-loads `messages` and `attachments`, which the tenant
   * resource does not serialise — so a ticket's conversation is unreadable
   * here however it is fetched.
   */
  showRecord(id: number): Observable<SupportTicket | undefined> {
    return this.api.get<SupportTicket>(`support-tickets/${id}`);
  }

  /**
   * The one write: at most `response`, `status` and `priority`.
   *
   * The response is **message-only** — `handleUpdate` returns
   * `messageResponse(...)` with no `data` — so `ApiClient` hands back
   * `undefined` on success. That `undefined` is not a failure and must not be
   * read as a ticket: `reviewed_by` and `reviewed_at` are stamped server-side
   * and stay invisible until the caller refetches.
   */
  updateRecord(
    id: number,
    payload: SupportTicketUpdatePayload,
    options: SupportTicketWriteOptions = {},
  ): Observable<void> {
    return this.api
      .put<never>(`support-tickets/${id}`, payload, options)
      .pipe(map(() => undefined));
  }
}

/**
 * Paging, the base `search`, the five exposed filters, and a sort **only when
 * the field is one the backend accepts**.
 *
 * Dropping an unsupported `sortBy` is deliberate: the backend does not reject
 * it, it silently falls back to `created_at DESC` — so sending `sortBy=status`
 * would leave the URL and the table header claiming a sort the server never
 * applied.
 *
 * `dateRange` must go out as a real two-element query array
 * (`dateRange[0]`/`dateRange[1]`): `SupportTicketFilter::dateRange()` returns
 * the builder untouched for anything that is not `count($dates) === 2`, so a
 * comma-joined scalar would silently filter nothing.
 */
function listParams(query: SupportTicketListQuery): Record<string, QueryParamValue> {
  const sortable: readonly string[] = SUPPORT_TICKET_SORTABLE_COLUMNS;
  const sort = query.sort && sortable.includes(query.sort.field) ? query.sort : undefined;

  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    status: query.status,
    priority: query.priority,
    creatorType: query.creatorType,
    creatorId: query.creatorId,
    ...rangeQueryParams('dateRange', query.dateRange),
    sortBy: sort?.field,
    sortDirection: sort?.direction,
  };
}
