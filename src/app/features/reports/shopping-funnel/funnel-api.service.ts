import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { ApiClient } from '@core/api/api-client.service';
import { backgroundPollContext } from '@core/api/crud-api.service';
import { FunnelQuery, jobStatus, parseJob, parseSnapshot, validJobId } from './funnel.model';

@Injectable({ providedIn: 'root' })
export class FunnelApiService {
  readonly audience: 'tenant' | 'vendor' | 'admin' = 'tenant';
  private readonly api = inject(ApiClient);
  read(query: FunnelQuery) {
    return this.api
      .get<unknown>('reports/shopping-funnel', { params: { ...query } })
      .pipe(map((value) => parseSnapshot(value)));
  }
  generate(query: FunnelQuery) {
    return this.api
      .post<unknown>('reports/shopping-funnel/generate', query)
      .pipe(map((value) => parseJob(value)));
  }
  generationStatus(id: string) {
    return this.api
      .get<{ status: unknown }>(`reports/shopping-funnel/generations/${this.id(id)}`, {
        context: backgroundPollContext(),
      })
      .pipe(map((value) => jobStatus(value?.status)));
  }
  export(query: FunnelQuery) {
    return this.api.post<{ job_id: string }>('reports/shopping-funnel/export', query).pipe(
      map((value) => {
        if (!validJobId(value?.job_id)) throw new Error('Invalid export job');
        return { id: value.job_id, status: 'queued' as const };
      }),
    );
  }
  exportStatus(id: string) {
    return this.api
      .get<{ status: unknown }>(`reports/shopping-funnel/exports/${this.id(id)}`, {
        context: backgroundPollContext(),
      })
      .pipe(map((value) => jobStatus(value?.status)));
  }
  download(id: string) {
    return this.api.getBlob(`reports/shopping-funnel/exports/${this.id(id)}/download`);
  }
  private id(value: string): string {
    if (!validJobId(value)) throw new Error('Invalid job reference');
    return encodeURIComponent(value);
  }
}
