import {
  SupportTicketPriority,
  SupportTicketPriorityValues,
} from '@domain/enums/support-ticket-priority';
import {
  SupportTicketStatus,
  SupportTicketStatusValues,
} from '@domain/enums/support-ticket-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';
import { MorphActorClass, morphActorClassQueryValue } from '@shared/utils/morph-actor';
import { SupportTicketTopic, SupportTicketTopicValues } from '@domain/enums/support-ticket-topic';

/**
 * The six keys `SupportTicketController::indexFilters()` whitelists on this
 * guard: `search`, `status`, `priority`, `creatorType`, `creatorId` and
 * `dateRange` — narrower than the platform admin's ten, which also reach the
 * assignee and reviewer columns.
 *
 * `tenantId` is implemented by `SupportTicketFilter` and the controller forces
 * it to the acting tenant before filtering, so it is absent here as everywhere
 * on this surface.
 *
 * `creatorType` compares against the **raw stored morph string** — a
 * fully-qualified PHP class name — while the resource returns a bare
 * `class_basename`. That asymmetry is owned entirely by
 * `@shared/utils/morph-actor`; nothing here spells a namespace.
 *
 * `SupportTicketFilter::dateRange()` is `whereBetween('created_at', $dates)`
 * and returns the builder untouched for anything that is not exactly two
 * elements, so the pair has to reach Laravel as `dateRange[0]`/`dateRange[1]`.
 * The URL carries it as a single `from,to` scalar; the API service splits it.
 */
export interface SupportTicketFilters {
  topic: SupportTicketTopic;
  orderId: number;
  unassigned: 1;
  mine: 1;
  slaOverdue: 1;
  status: SupportTicketStatus;
  priority: SupportTicketPriority;
  creatorType: MorphActorClass;
  creatorId: number;
  /** `whereBetween('created_at', $dates)` — exactly two elements or ignored. */
  dateRange: readonly [string, string];
}

export const SUPPORT_TICKET_FILTER_SPEC: FilterSpec<SupportTicketFilters> = {
  topic: intEnumQueryValue(SupportTicketTopicValues),
  orderId: positiveIntegerQueryValue,
  unassigned: intEnumQueryValue([1] as const),
  mine: intEnumQueryValue([1] as const),
  slaOverdue: intEnumQueryValue([1] as const),
  status: intEnumQueryValue(SupportTicketStatusValues),
  priority: intEnumQueryValue(SupportTicketPriorityValues),
  creatorType: morphActorClassQueryValue,
  creatorId: positiveIntegerQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type SupportTicketListQuery = ListQuery<SupportTicketFilters>;

/**
 * `BaseController::indexSortableColumns()` — the base three plus `status` and
 * `priority`, which physically exist on `support_tickets`. Anything else
 * silently falls back to `created_at DESC`, so nothing else is offered.
 */
export const SUPPORT_TICKET_SORTABLE_COLUMNS = [
  'id',
  'created_at',
  'updated_at',
  'status',
  'priority',
] as const;

/** The page sizes every list in this module offers. */
export const SUPPORT_TICKET_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
