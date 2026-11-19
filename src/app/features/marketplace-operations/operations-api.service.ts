import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import {
  CaseCommand,
  CaseEvent,
  CaseOpening,
  OperationsPage,
  OperationsSummary,
  PolicyDraft,
  QueueItem,
  QueueKey,
  ServiceCase,
  ServicePolicy,
} from './operations.models';
import type { ServiceCaseStatus } from '@domain/enums';
import {
  ReconciliationAction,
  ReconciliationCase,
  ReconciliationCommand,
  ReconciliationQueue,
  ReconciliationSelection,
} from './reconciliation.models';

@Injectable({ providedIn: 'root' })
export class OperationsApiService extends CrudApiService<ServiceCase> {
  private readonly base = 'marketplace-operations';
  constructor() {
    super(inject(ApiClient), 'marketplace-operations/cases');
  }
  summary() {
    return this.api.get<OperationsSummary>(`${this.base}/summary`);
  }
  policies() {
    return this.api.get<ServicePolicy[]>(`${this.base}/policies`);
  }
  publish(input: PolicyDraft) {
    return this.api.post<ServicePolicy>(`${this.base}/policies`, input);
  }
  cases(page = 1, status?: ServiceCaseStatus, search = '') {
    return this.api.get<OperationsPage<ServiceCase>>(`${this.base}/cases`, {
      params: {
        page,
        ...(status ? { case_status: status } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      },
    });
  }
  detail(id: number) {
    return this.api.get<ServiceCase>(`${this.base}/cases/${id}`);
  }
  events(id: number, beforeId: number) {
    return this.api.get<{ items: CaseEvent[]; next_before_id: number | null }>(
      `${this.base}/cases/${id}/events`,
      { params: { before_id: beforeId } },
    );
  }
  reviewers() {
    return this.api.get<{ id: number; name: string }[]>(`${this.base}/reviewers`);
  }
  participants(search = '', page = 1) {
    return this.api.get<OperationsPage<{ id: number; name: string; status: number }>>(
      `${this.base}/participants`,
      { params: { page, ...(search.trim() ? { search: search.trim() } : {}) } },
    );
  }
  open(input: CaseOpening) {
    return this.api.post<ServiceCase>(`${this.base}/cases`, input);
  }
  review(id: number, input: CaseCommand & { outcome: ServiceCaseStatus }) {
    return this.api.post<ServiceCase>(`${this.base}/cases/${id}/review`, input);
  }
  assign(id: number, input: CaseCommand & { owner_id: number; due_at?: string | null }) {
    return this.api.put<ServiceCase>(`${this.base}/cases/${id}/assignment`, input);
  }
  queue(key: QueueKey, page = 1) {
    return this.api.get<OperationsPage<QueueItem>>(`${this.base}/queues/${key}`, {
      params: { page },
    });
  }

  reconciliationDetail({ queue, id }: ReconciliationSelection) {
    return this.api.get<ReconciliationCase>(`${queue}/${encodeURIComponent(id)}`);
  }

  reconciliationHistory(queue: ReconciliationQueue, sourceId: number, page: number) {
    const key = queue === 'payment-reconciliation' ? 'payment_id' : 'refund_id';

    return this.api.get<OperationsPage<ReconciliationCase>>(queue, {
      params: { [key]: sourceId, page },
    });
  }

  reconciliationCommand(
    { queue, id }: ReconciliationSelection,
    action: ReconciliationAction,
    input: ReconciliationCommand,
  ) {
    return this.api.post<ReconciliationCase>(`${queue}/${encodeURIComponent(id)}/${action}`, input);
  }
}
