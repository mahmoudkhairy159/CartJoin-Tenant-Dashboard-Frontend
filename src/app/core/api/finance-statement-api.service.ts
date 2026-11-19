import { HttpContext } from '@angular/common/http';
import { Injectable, Signal, inject, signal } from '@angular/core';
import { TimeoutError, map, retry, throwError, timeout, timer } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { ExportJobStatus } from '@domain/models/export-job.model';
import { ExportButtonApi } from '@shared/components/export-button/export-button.component';

export type FinanceStatement = 'commissions' | 'settlements';

export interface FinanceStatementFilters {
  currency_id: number;
  vendor_id?: number;
  from: string;
  to: string;
}

const statusMap = {
  queued: 'QUEUED',
  processing: 'PROCESSING',
  ready: 'COMPLETED',
  failed: 'FAILED',
  expired: 'EXPIRED',
} as const satisfies Record<string, ExportJobStatus>;

interface StatementJob {
  job_id: string;
  status: keyof typeof statusMap;
  requested_at?: string;
  completed_at?: string | null;
  expires_at?: string;
  reason?: string;
}

@Injectable({ providedIn: 'root' })
export class FinanceStatementApi {
  private readonly api = inject(ApiClient);

  source(
    resource: FinanceStatement,
    filters: () => FinanceStatementFilters,
    context?: HttpContext,
  ): ExportButtonApi & { lastRequested: Signal<FinanceStatementFilters | null> } {
    const lastRequested = signal<FinanceStatementFilters | null>(null);
    return {
      lastRequested: lastRequested.asReadonly(),
      start: () => {
        const payload = filters();
        lastRequested.set(payload);
        return this.api.post<StatementJob>(resource + '/export', payload, { context }).pipe(
          timeout(15000),
          map(
            (job) =>
              job && {
                job_id: this.id(job.job_id),
                status: statusMap[job.status],
                estimated_count: 0,
              },
          ),
        );
      },
      status: (jobId) =>
        this.api.get<StatementJob>(resource + '/exports/' + this.id(jobId)).pipe(
          timeout({ first: 10_000 }),
          retry({
            count: 1,
            delay: (error: unknown) =>
              error instanceof TimeoutError ? timer(250) : throwError(() => error),
          }),
          map(
            (job) =>
              job && {
                job_id: jobId,
                status: statusMap[job.status],
                requested_at: job.requested_at ?? '',
                completed_at: job.completed_at ?? null,
                expires_at: job.expires_at,
                error:
                  job.reason === 'ledger_incomplete'
                    ? 'settlements.export.incompleteLedger'
                    : undefined,
              },
          ),
        ),
      download: (jobId) => this.api.getBlob(resource + '/exports/' + this.id(jobId) + '/download'),
    };
  }

  private id(jobId: string): string {
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(jobId)) {
      throw new Error('Invalid statement job ID');
    }

    return jobId;
  }
}
