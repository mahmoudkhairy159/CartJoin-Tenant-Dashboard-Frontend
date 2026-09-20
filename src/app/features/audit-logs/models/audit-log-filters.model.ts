import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  stringQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';
import { MorphActorClass, morphActorClassQueryValue } from '@shared/utils/morph-actor';

/**
 * `AuditLogFilter`, reached through `$request->except(['tenant_id'])` — so
 * every method on the class is callable rather than a curated whitelist.
 *
 * `tenantId` is implemented and the service overwrites it with the acting
 * tenant before filtering, so it is absent here as everywhere on this surface.
 *
 * `causerType` and `subjectType` compare against the **raw stored morph
 * string** — a fully-qualified PHP class name — which is what the rows carry.
 * The causer side reuses the shared actor allow-list; the subject side is left
 * as free text because the subject can be any audited model, and nothing on
 * this guard enumerates them.
 *
 * **Nothing is sortable.** `listForTenant` paginates the filtered query and
 * never reads `sortBy` or `sortDirection`.
 */
export interface AuditLogFilters {
  event: string;
  causerType: MorphActorClass;
  causerId: number;
  subjectType: string;
  subjectId: number;
  /** `whereBetween('created_at', $dates)` — exactly two elements or ignored. */
  dateRange: readonly [string, string];
}

export const AUDIT_LOG_FILTER_SPEC: FilterSpec<AuditLogFilters> = {
  event: stringQueryValue,
  causerType: morphActorClassQueryValue,
  causerId: positiveIntegerQueryValue,
  subjectType: stringQueryValue,
  subjectId: positiveIntegerQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type AuditLogListQuery = ListQuery<AuditLogFilters>;

/**
 * The events Spatie writes for a model change. Free text in the column and in
 * the filter — there is no enum and no endpoint listing them — so these are
 * offered as convenient options rather than as an exhaustive set.
 */
export const AUDIT_LOG_COMMON_EVENTS = ['created', 'updated', 'deleted'] as const;

/** `AuditLogController::export` caps the response at 10 000 rows. */
export const AUDIT_LOG_EXPORT_LIMIT = 10000;
