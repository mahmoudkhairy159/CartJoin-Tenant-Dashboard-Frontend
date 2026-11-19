import type {
  ProductReviewAction,
  ServiceCaseKind,
  ServiceCaseStatus,
  ServiceCaseEventKind,
  OperationsActorType,
} from '@domain/enums';
import { ReconciliationQueue } from './reconciliation.models';

export interface OperationsPage<T> {
  items: T[];
  pagination: { current_page: number; last_page: number; per_page: number; total: number };
}

export interface PolicyCopy {
  title: string;
  body: string;
}
export interface ServicePolicy {
  id: number;
  version: number;
  policy_hash: string;
  dispatch_hours: number | null;
  required_document_types: number[];
  required_expiry_types: number[];
  published_at: string;
  translations: Record<'en' | 'ar', PolicyCopy>;
}
export interface PolicyDraft {
  idempotency_key: string;
  en: PolicyCopy;
  ar: PolicyCopy;
  dispatch_hours: number | null;
  required_document_types: number[];
  required_expiry_types: number[];
}
export interface CaseEvent {
  id: number;
  event_kind: ServiceCaseEventKind;
  actor_type: OperationsActorType;
  from_status: ServiceCaseStatus | null;
  to_status: ServiceCaseStatus;
  result_revision: number;
  message: string;
  changes: Record<string, { from: unknown; to: unknown }>;
  occurred_at: string;
}
export interface ServiceCase {
  id: number;
  kind: ServiceCaseKind;
  status: ServiceCaseStatus;
  revision: number;
  tenant_id?: number;
  vendor_id: number;
  vendor_name: string;
  title: string;
  message: string;
  order_id: number | null;
  document_id: number | null;
  source_reference: string | null;
  due_at: string | null;
  created_at: string;
  owner_id?: number | null;
  owner_name?: string | null;
  owner_active?: boolean;
  can_appeal: boolean;
  events?: CaseEvent[];
  history_before_id?: number | null;
}
export interface CaseCommand {
  idempotency_key: string;
  expected_revision: number;
  message: string;
}
export interface CaseOpening {
  idempotency_key: string;
  vendor_id: number;
  kind: ServiceCaseKind;
  title: string;
  message: string;
  source_id?: number | null;
  owner_id?: number | null;
  due_at?: string | null;
}
export interface OperationsSummary {
  cases: {
    open: number;
    response_received: number;
    warning: number;
    resolved: number;
    dismissed: number;
    overdue: number;
  };
  pending_order_projections: number;
  generated_at: string;
}
export type QueueKey =
  | 'late-dispatch'
  | 'fulfillment-attention'
  | 'delivery-attention'
  | 'settlement-review'
  | 'return-refund-attention'
  | 'cod-reconciliation'
  | 'document-expiry'
  | 'required-evidence'
  | 'participation'
  | 'offers-under-review'
  | 'publication-corrections'
  | 'open-returns'
  | 'payout-exceptions'
  | ReconciliationQueue;
export interface QueueItem {
  case_id?: string | null;
  state?: string | null;
  reason?: string | null;
  review_id?: number | null;
  review_action?: ProductReviewAction | null;
  review_revision?: number | null;
  reviewed_at?: string | null;
  queue_id: number;
  tenant_id: number;
  vendor_id: number | null;
  vendor_name: string | null;
  source_id: number;
  reference?: string | null;
  status?: number;
  document_type?: number;
  policy_version?: number;
  due_at?: string | null;
  expires_on?: string | null;
  observed_at: string | null;
  amount?: string;
  currency_id?: number;
  currency_code?: string | null;
}
