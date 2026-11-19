import type { PermissionKey } from '@core/authorization/permission-keys';
import type { ReconciliationQueue } from './reconciliation.models';

export const RECONCILIATION_PERMISSIONS = {
  'payment-reconciliation': {
    show: 'payment-reconciliation.show',
    review: 'payment-reconciliation.review',
  },
  'refund-reconciliation': {
    show: 'refund-reconciliation.show',
    review: 'refund-reconciliation.review',
    retry: 'refund-reconciliation.retry',
  },
} as const satisfies Record<ReconciliationQueue, Record<string, PermissionKey>>;
