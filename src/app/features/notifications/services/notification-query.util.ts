import { QueryParamValue } from '@core/api/query-params.util';
import {
  NOTIFICATION_PAGE_SIZE,
  NotificationInboxQuery,
} from '../models/notification-filters.model';

/**
 * Builds the query string for `GET /notifications`.
 *
 * Only the five keys `NotificationIndexRequest` validates are emitted:
 * `read`, `channel`, `status`, `search`, `per_page`. The controller narrows the
 * request through `array_intersect_key` before it reaches the service, so
 * anything else would be dropped server-side anyway — emitting it would just
 * make the URL lie about what is filtering the list.
 *
 * `toQueryParams` drops `null`, `undefined` and `''`, so an unset filter simply
 * does not appear.
 */
export function notificationInboxParams(
  query: NotificationInboxQuery = {},
): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? NOTIFICATION_PAGE_SIZE,
    search: query.search,
    read: query.read,
    channel: query.channel,
    status: query.status,
  };
}
