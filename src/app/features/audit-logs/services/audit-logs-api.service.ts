import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { AuditLog } from '@domain/models/audit-log.model';
import { rangeQueryParams } from '@shared/utils/list-query';
import { AuditLogListQuery } from '../models/audit-log-filters.model';

/**
 * Audit logs, from `Modules/AuditLog/routes/tenant-api.php` — three reads and
 * no writes.
 *
 * ⚠️ **`GET /audit-logs/export` is not a file.** It answers
 * `AuditLogResource::collection(...)` — the same rows as the list, capped at
 * 10 000 — inside the ordinary success envelope. There is no
 * `Content-Disposition`, no job id and nothing to poll, so the shared
 * `export-button` cannot drive it: it is modelled here as what it is, a bulk
 * read, and the screen converts the rows to CSV itself.
 *
 * A record's id is `int|string` in the controller signature, so it is passed
 * through as given rather than coerced.
 */
@Injectable({ providedIn: 'root' })
export class AuditLogsApiService {
  private readonly api = inject(ApiClient);

  queueExport(params: Record<string, string | number>): Observable<{ job_id: string } | undefined> {
    return this.api.post<{ job_id: string }>('audit-logs/export', params);
  }

  listRecords(query: AuditLogListQuery = {}): Observable<Paginated<AuditLog> | undefined> {
    return this.api.get<Paginated<AuditLog>>('audit-logs', {
      params: toQueryParams(listParams(query)),
    });
  }

  showRecord(id: number | string): Observable<AuditLog | undefined> {
    return this.api.get<AuditLog>(`audit-logs/${id}`);
  }

  /**
   * The bulk read behind the export button: the list's filters, every matching
   * row up to the server's 10 000 cap, and no paging.
   *
   * `ApiClient` unwraps the envelope, so this resolves to the array itself.
   */
  exportRows(query: AuditLogListQuery = {}): Observable<readonly AuditLog[]> {
    const { page: _page, per_page: _perPage, ...filters } = listParams(query);

    return this.api
      .get<readonly AuditLog[]>('audit-logs/export', { params: toQueryParams(filters) })
      .pipe(map((rows) => rows ?? []));
  }
}

/**
 * `dateRange` must reach Laravel as a real two-element query array
 * (`dateRange[0]`/`dateRange[1]`): `AuditLogFilter::dateRange()` returns the
 * unfiltered builder for anything that is not `count($dates) === 2`, so a
 * comma-joined scalar would silently do nothing.
 */
function listParams(query: AuditLogListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    event: query.event,
    causerType: query.causerType,
    causerId: query.causerId,
    subjectType: query.subjectType,
    subjectId: query.subjectId,
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}
