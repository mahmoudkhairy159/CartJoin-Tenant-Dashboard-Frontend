import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { Paginated } from '@core/models/paginated.model';
import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { toQueryParams } from '@core/api/query-params.util';
import {
  MarkAllAsReadResult,
  MyNotification,
  NotificationUnreadCount,
  NotificationSubscription,
  NotificationTopic,
  TopicSubscriptionPayload,
  TopicSubscriptionResult,
  TopicUnsubscriptionPayload,
} from '../models/notification.model';
import { NotificationInboxQuery } from '../models/notification-filters.model';
import { notificationInboxParams } from './notification-query.util';

/**
 * Personal inbox and topic subscriptions use `auth:tenant-api` in
 * `Modules/Notification/routes/tenant-api.php`. No additional tenant permission
 * is required. Campaigns have separate permissions and routes.
 *
 * `BaseUserNotificationController` scopes reads to the authenticated recipient
 * by `(user_id, user_type)`, so `listMine()` uses `GET /notifications` directly.
 *
 * `index` paginates as `data.items[] + data.pagination`
 * (`Shared\NotificationCollection`), which `ApiClient` normalizes to
 * `Paginated<T>` like any other list.
 */
@Injectable({ providedIn: 'root' })
export class NotificationsApiService {
  private readonly api = inject(ApiClient);
  private readonly resourcePath = 'notifications';

  /**
   * The signed-in tenant admin's own inbox.
   *
   * `background: true` suppresses the global loading bar, for the bell's poll.
   */
  listMine(
    query: NotificationInboxQuery = {},
    options: { background?: boolean } = {},
  ): Observable<Paginated<MyNotification> & Partial<NotificationUnreadCount> | undefined> {
    return this.api.get<Paginated<MyNotification> & Partial<NotificationUnreadCount>>(this.resourcePath, {
      params: toQueryParams(notificationInboxParams(query)),
      context: options.background ? new HttpContext().set(SKIP_GLOBAL_LOADING, true) : undefined,
    });
  }

  showMine(id: number): Observable<MyNotification | undefined> {
    return this.api.get<MyNotification>(`${this.resourcePath}/${id}`);
  }

  /** Returns the updated row, which the caller may ignore. */
  markMineAsRead(id: number): Observable<(MyNotification & Partial<NotificationUnreadCount>) | undefined> {
    return this.api.post<MyNotification & Partial<NotificationUnreadCount>>(`${this.resourcePath}/${id}/mark-as-read`);
  }

  markAllMineAsRead(): Observable<MarkAllAsReadResult | undefined> {
    return this.api.post<MarkAllAsReadResult>(`${this.resourcePath}/mark-all-as-read`);
  }

  /** Active topics available to subscribe to. Returns `{ items }`, not a page. */
  topics(): Observable<{ items: NotificationTopic[] } | undefined> {
    return this.api.get<{ items: NotificationTopic[] }>(`${this.resourcePath}/topics`);
  }

  subscriptions(): Observable<{ items: NotificationSubscription[] } | undefined> {
    return this.api.get<{ items: NotificationSubscription[] }>(
      `${this.resourcePath}/subscriptions`,
    );
  }

  subscribe(payload: TopicSubscriptionPayload): Observable<TopicSubscriptionResult | undefined> {
    return this.api.post<TopicSubscriptionResult>(`${this.resourcePath}/topics/subscribe`, payload);
  }

  unsubscribe(
    payload: TopicUnsubscriptionPayload,
  ): Observable<TopicSubscriptionResult | undefined> {
    return this.api.post<TopicSubscriptionResult>(
      `${this.resourcePath}/topics/unsubscribe`,
      payload,
    );
  }
  dismissMine(id: number): Observable<NotificationUnreadCount | undefined> {
    return this.api.post<NotificationUnreadCount>(`${this.resourcePath}/${id}/dismiss`);
  }
}
