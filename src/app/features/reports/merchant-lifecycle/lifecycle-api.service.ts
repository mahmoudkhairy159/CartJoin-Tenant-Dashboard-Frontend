import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { ApiClient } from '@core/api/api-client.service';
import { backgroundPollContext } from '@core/api/crud-api.service';
import { LifecycleQuery, jobStatus, parseJob, parseSnapshot, validJobId } from './lifecycle.model';

@Injectable({ providedIn: 'root' })
export class LifecycleApiService {
  readonly audience: 'tenant' | 'vendor' | 'admin' = 'tenant';
  private readonly api = inject(ApiClient);
  read(query: LifecycleQuery) {
    return this.api
      .get<unknown>('reports/merchant-lifecycle', { params: { ...query } })
      .pipe(map((value) => parseSnapshot(value, this.audience)));
  }
  generate(query: LifecycleQuery) {
    return this.api
      .post<unknown>('reports/merchant-lifecycle/generate', query)
      .pipe(map((value) => parseJob(value)));
  }
  generationStatus(id: string) {
    return this.api
      .get<{ status: unknown }>(`reports/merchant-lifecycle/generations/${this.id(id)}`, {
        context: backgroundPollContext(),
      })
      .pipe(map((value) => jobStatus(value?.status)));
  }
  export(query: LifecycleQuery) {
    return this.api.post<{ job_id: string }>('reports/merchant-lifecycle/export', query).pipe(
      map((value) => {
        if (!validJobId(value?.job_id)) throw new Error('Invalid export job');
        return { id: value.job_id, status: 'queued' as const };
      }),
    );
  }
  exportStatus(id: string) {
    return this.api
      .get<{ status: unknown }>(`reports/merchant-lifecycle/exports/${this.id(id)}`, {
        context: backgroundPollContext(),
      })
      .pipe(map((value) => jobStatus(value?.status)));
  }
  download(id: string) {
    return this.api.getBlob(`reports/merchant-lifecycle/exports/${this.id(id)}/download`);
  }
  private id(value: string): string {
    if (!validJobId(value)) throw new Error('Invalid job reference');
    return encodeURIComponent(value);
  }
}
