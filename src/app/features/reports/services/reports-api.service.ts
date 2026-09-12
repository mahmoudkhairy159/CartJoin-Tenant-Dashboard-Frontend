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
 * `queued|processing|ready|failed` with a `download_url`, not the
 * `QUEUED/COMPLETED` + `job_id` shape `CrudApiService`'s export helpers parse.
 * That is why none of them is reused here.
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
}
