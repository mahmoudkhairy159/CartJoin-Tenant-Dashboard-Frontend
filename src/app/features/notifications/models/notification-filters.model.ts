import { FilterSpec, ListQuery, enumQueryValue, stringQueryValue } from '@shared/utils/list-query';
import { NOTIFICATION_CHANNELS, NOTIFICATION_STATUSES } from './notification.model';

/**
 * `NotificationIndexRequest` — the complete set of legal keys for the tenant
 * inbox, and therefore the complete filter surface:
 *
 * ```php
 * 'read'     => ['nullable', 'boolean'],
 * 'channel'  => ['nullable', 'string', 'max:191'],
 * 'status'   => ['nullable', 'string', Rule::in(['pending', 'sent', 'failed'])],
 * 'search'   => ['nullable', 'string', 'max:255'],
 * 'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
 * ```
 *
 * Much narrower than the platform admin's ten-key filter, and necessarily so:
 * `BaseUserNotificationController::index` scopes every read to the authenticated
 * recipient by `(user_id, user_type)`, so there is no recipient to filter by.
 * Do not port `userId`, `userType`, `topicId` or `isBroadcast` from that
 * surface — the backend passes only the four keys above through
 * `array_intersect_key`, and anything else is silently dropped.
 *
 * Unlike the admin list, `channel` is a real filter here: nothing overrides it
 * server-side, so email and SMS rows are reachable.
 */
export interface NotificationInboxFilters {
  read: 0 | 1;
  channel: (typeof NOTIFICATION_CHANNELS)[number];
  status: (typeof NOTIFICATION_STATUSES)[number];
}

export const NOTIFICATION_INBOX_FILTER_SPEC: FilterSpec<NotificationInboxFilters> = {
  // `'boolean'` accepts 0/1, which is also how every other tinyint filter in
  // the application travels.
  read: (value) => (value === '0' || value === '1' ? (Number(value) as 0 | 1) : undefined),
  channel: enumQueryValue(NOTIFICATION_CHANNELS),
  status: enumQueryValue(NOTIFICATION_STATUSES),
};

export type NotificationInboxQuery = ListQuery<NotificationInboxFilters>;

/**
 * **Nothing is sortable.** No `sortBy`/`sortDirection` is read anywhere in the
 * module, so the table declares no sortable columns and the query never emits
 * sort params.
 */
export const NOTIFICATION_SORTABLE_COLUMNS: readonly string[] = [];

/** `per_page` is honoured (default 15, max 100), so a page-size selector is real. */
export const NOTIFICATION_PAGE_SIZE = 15;
export const NOTIFICATION_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];

/** The header bell asks for a short page; the inbox page uses the list default. */
export const NOTIFICATION_BELL_PAGE_SIZE = 10;

/** Kept for the search box, which is a plain `search` param rather than a filter. */
export const NOTIFICATION_SEARCH_QUERY_VALUE = stringQueryValue;
