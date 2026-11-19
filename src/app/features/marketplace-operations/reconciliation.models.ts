export type ReconciliationQueue = 'payment-reconciliation' | 'refund-reconciliation';

export const RECONCILIATION_QUEUES: readonly ReconciliationQueue[] = [
  'payment-reconciliation',
  'refund-reconciliation',
];

export function isReconciliationQueue(key: string): key is ReconciliationQueue {
  return RECONCILIATION_QUEUES.some((queue) => queue === key);
}

export interface ReconciliationSelection {
  queue: ReconciliationQueue;
  id: string;
  tenantId: number;
}

export interface ReconciliationEvent {
  id: number;
  type: string;
  reason: string | null;
  actor_id: number | null;
  created_at: string;
}

export interface ReconciliationCase {
  id: string;
  tenant_id: number;
  kind: string;
  state: string;
  reason: string;
  owner_id: number | null;
  invoice_id: number | null;
  order_id: number | null;
  refund_id: number | null;
  payment_id: number | null;
  /** Exact filtered list reference, including a hosted case retained before payment creation. */
  matched_source_id?: number;
  payment_event_id: number | null;
  amount: string | null;
  currency_id: number | null;
  currency_code?: string | null;
  provider: string | null;
  revision: number;
  opened_at: string;
  due_at: string | null;
  resolved_at: string | null;
  actions: string[];
  events?: ReconciliationEvent[];
}

export type ReconciliationAction =
  'assign' | 'request-check' | 'submit-evidence' | 'replace-failed-leg';

export interface ReconciliationCommand {
  request_key: string;
  revision: number;
  event_id?: number;
  reference?: string;
}
