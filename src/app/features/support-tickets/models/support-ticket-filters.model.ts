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
} from '@shared/utils/list-query';
import { MorphActorClass, morphActorClassQueryValue } from '@shared/utils/morph-actor';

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
 * `dateRange` is implemented but not exposed: the shared URL-query pipeline
 * carries scalar filters and there is no shared date-pair control, the same
 * decision the rest of this surface made.
 */
export interface SupportTicketFilters {
  status: SupportTicketStatus;
  priority: SupportTicketPriority;
  creatorType: MorphActorClass;
  creatorId: number;
}

export const SUPPORT_TICKET_FILTER_SPEC: FilterSpec<SupportTicketFilters> = {
  status: intEnumQueryValue(SupportTicketStatusValues),
  priority: intEnumQueryValue(SupportTicketPriorityValues),
  creatorType: morphActorClassQueryValue,
  creatorId: positiveIntegerQueryValue,
};

export type SupportTicketListQuery = ListQuery<SupportTicketFilters>;

/**
 * **Narrower than the filters.** `indexSortableColumns()` is not overridden, so
 * `BaseController` accepts only these three; anything else silently falls back
 * to `created_at DESC`.
 *
 * `status` and `priority` are filterable but **not** sortable — the sort a
 * ticket queue most wants is the one the backend refuses. Neither column
 * renders a sort affordance.
 */
export const SUPPORT_TICKET_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;
