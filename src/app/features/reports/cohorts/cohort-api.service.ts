import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { ApiClient } from '@core/api/api-client.service';
import { backgroundPollContext } from '@core/api/crud-api.service';
import { CohortQuery, jobStatus, parseJob, parseSnapshot, validJobId } from './cohort.model';

@Injectable({ providedIn: 'root' })
export class CohortApiService {
  readonly audience: 'tenant' | 'vendor' | 'admin' = 'tenant';
  private readonly api = inject(ApiClient);
  read(query: CohortQuery) {
    return this.api
      .get<unknown>('reports/customer-cohorts', { params: { ...query } })
      .pipe(map((value) => parseSnapshot(value, this.audience)));
  }
  generate(query: CohortQuery) {
    return this.api
      .post<unknown>('reports/customer-cohorts/generate', query)
      .pipe(map((value) => parseJob(value)));
  }
  generationStatus(id: string) {
    return this.api
      .get<{ status: unknown }>(`reports/customer-cohorts/generations/${this.id(id)}`, {
        context: backgroundPollContext(),
      })
      .pipe(map((value) => jobStatus(value?.status)));
  }
  export(query: CohortQuery) {
    return this.api.post<{ job_id: string }>('reports/customer-cohorts/export', query).pipe(
      map((value) => {
        if (!validJobId(value?.job_id)) throw new Error('Invalid export job');
        return { id: value.job_id, status: 'queued' as const };
      }),
    );
  }
  exportStatus(id: string) {
    return this.api
      .get<{ status: unknown }>(`reports/exports/${this.id(id)}`, {
        context: backgroundPollContext(),
      })
      .pipe(map((value) => jobStatus(value?.status)));
  }
  download(id: string) {
    return this.api.getBlob(`reports/exports/${this.id(id)}/download`);
  }
  private id(value: string): string {
    if (!validJobId(value)) throw new Error('Invalid job reference');
    return encodeURIComponent(value);
  }
}
