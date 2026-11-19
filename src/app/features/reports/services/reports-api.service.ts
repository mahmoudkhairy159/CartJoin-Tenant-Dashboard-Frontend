import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { backgroundPollContext } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import {
  ReportExportDispatch,
  ReportExportStatus,
  ReportPayload,
  ReportQuery,
  ReportType,
} from '@domain/models/report.model';
import { validJobId } from '../cohorts/cohort.model';

export interface ReportWriteOptions {
  context?: HttpContext;
}

/**
 * Commerce reports, from `Modules/Reports/routes/tenant-api.php`.
 *
 * ⚠️ **A report that has not been generated is a 200, not a 404.** `read()`
 * answers `{available: false, reason: 'not_yet_available'}` for a period no
 * snapshot covers — and the match is **exact**, so "the week containing this
 * day" is not a substitute for the day. Callers must branch on `available`
 * rather than on the HTTP status.
 *
 * ⚠️ **The export's status vocabulary is this module's own**: lowercase
 * `queued|processing|ready|failed`, not the `QUEUED/COMPLETED` + `job_id`
 * shape `CrudApiService`'s export helpers parse. That is why none of them is
 * reused here.
 *
 * ⚠️ **The download is a fixed path, not a URL.** The status payload carries
 * no `download_url`; the finished artifact streams from
 * `reports/exports/{jobId}/download` under the same `tenant-api` guard and
 * `reports.export` permission, as a private `no-store` JSON attachment.
 *
 * The acting tenant is resolved server-side from the JWT: nothing here (or in
 * any report request) sends a tenant scope of any kind.
 *
 * The poll opts out of the global loading bar through the shared
 * `backgroundPollContext()`, like every other repeated status check.
 */
@Injectable({ providedIn: 'root' })
export class ReportsApiService {
  private readonly api = inject(ApiClient);

  read(type: ReportType, query: ReportQuery): Observable<ReportPayload | undefined> {
    return this.api.get<ReportPayload>(`reports/${type}`, {
      params: toQueryParams({ period: query.period, from: query.from, to: query.to }),
    });
  }

  /** Queues the export and answers `{job_id}` — nothing else. */
  startExport(
    type: ReportType,
    query: ReportQuery,
    options: ReportWriteOptions = {},
  ): Observable<ReportExportDispatch | undefined> {
    return this.api.post<ReportExportDispatch>(`reports/${type}/export`, undefined, {
      ...options,
      params: toQueryParams({ period: query.period, from: query.from, to: query.to }),
    });
  }

  /**
   * Polls one job. Not permission-gated — the job is matched to the calling
   * actor instead, so another admin's job id answers 404.
   */
  exportStatus(jobId: string): Observable<ReportExportStatus | undefined> {
    return this.api.get<ReportExportStatus>(`reports/exports/${jobId}`, {
      context: backgroundPollContext(),
    });
  }

  /**
   * Fetches the finished artifact by job id on the fixed authenticated path —
   * the same boundary `CohortApiService` draws. A non-UUID id can only be a
   * client bug or tampering (the route's `whereUuid` would 404 it anyway), so
   * it is rejected before a request is issued, and a foreign URL is never
   * fetched.
   */
  download(jobId: string): Observable<Blob> {
    return this.api.getBlob(`reports/exports/${this.id(jobId)}/download`);
  }

  private id(value: string): string {
    if (!validJobId(value)) {
      throw new Error('Invalid report export job reference');
    }
    return encodeURIComponent(value);
  }
}
