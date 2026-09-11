import { ReturnRefundMethod, ReturnRefundMethodValues } from '@domain/enums/return-refund-method';
import { ReturnStatus, ReturnStatusValues } from '@domain/enums/return-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
} from '@shared/utils/list-query';

/**
 * `OrderReturnController::index` forwards the whole query string into
 * `ReturnRequestFilter`, which implements
 * `search, status, tenantId, orderId, userId, refundMethod, dateRange`.
 *
 * `tenantId` is scoped server-side, `dateRange` is a pair with no shared
 * control. `orderId` and `userId` are relationship-scope keys, used when this
 * list is embedded on an order or customer page rather than picked from a
 * toolbar.
 *
 * **Nothing is sortable** — `listForTenant` paginates the filtered query and
 * reads no sort parameter.
 */
export interface ReturnFilters {
  status: ReturnStatus;
  refundMethod: ReturnRefundMethod;
  /** Relationship-scope keys; no toolbar control. */
  orderId: number;
  userId: number;
}

export const RETURN_FILTER_SPEC: FilterSpec<ReturnFilters> = {
  status: intEnumQueryValue(ReturnStatusValues),
  refundMethod: intEnumQueryValue(ReturnRefundMethodValues),
  orderId: positiveIntegerQueryValue,
  userId: positiveIntegerQueryValue,
};

export type ReturnPageQuery = ListQuery<ReturnFilters>;
