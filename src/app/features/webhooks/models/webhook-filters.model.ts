import {
  WEBHOOK_DELIVERY_STATUS_NAMES,
  WEBHOOK_SUBSCRIBABLE_EVENTS,
  WebhookDeliveryStatusName,
  WebhookEvent,
} from '@domain/models/webhook.model';
import {
  FilterSpec,
  ListQuery,
  enumQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * `TenantWebhookFilter` and `TenantWebhookDeliveryFilter`, reached through
 * `$request->except('tenant_id')` — so **every** filter method on both classes
 * is callable, not a curated whitelist.
 *
 * Both also implement `tenantId`, and both repositories `unset()` it and scope
 * by the acting tenant before filtering — so it is absent here, as everywhere
 * on this surface.
 *
 * `blocked` and `disabled` are **tri-state in effect, binary in the wire
 * format**: sending `0` means "not blocked" (`whereNull`), not "any", so the
 * filter is offered as blocked-only / not-blocked rather than as a toggle that
 * silently narrows.
 *
 * **Nothing is sortable.** Both `listForTenant` calls paginate the filtered
 * query and never read `sortBy` or `sortDirection`.
 *
 * `event` matches with `whereJsonContains`, so it takes one catalogue event
 * rather than free text.
 */
export interface WebhookFilters {
  isActive: 0 | 1;
  blocked: 0 | 1;
  disabled: 0 | 1;
  event: WebhookEvent;
}

export const WEBHOOK_FILTER_SPEC: FilterSpec<WebhookFilters> = {
  isActive: zeroOrOneQueryValue,
  blocked: zeroOrOneQueryValue,
  disabled: zeroOrOneQueryValue,
  event: enumQueryValue(WEBHOOK_SUBSCRIBABLE_EVENTS),
};

export type WebhookListQuery = ListQuery<WebhookFilters>;

/**
 * Delivery filters.
 *
 * `status` accepts the enum **name** or its int, and the resource serialises
 * the name — so the name is what round-trips, and what the URL carries.
 *
 * `deliveryId` is an exact `public_id` match; `tenantWebhookId` is set by the
 * path, not by a control.
 */
export interface WebhookDeliveryFilters {
  status: WebhookDeliveryStatusName;
  eventType: WebhookEvent;
}

export const WEBHOOK_DELIVERY_FILTER_SPEC: FilterSpec<WebhookDeliveryFilters> = {
  status: enumQueryValue(WEBHOOK_DELIVERY_STATUS_NAMES),
  eventType: enumQueryValue(WEBHOOK_SUBSCRIBABLE_EVENTS),
};

export type WebhookDeliveryListQuery = ListQuery<WebhookDeliveryFilters>;
