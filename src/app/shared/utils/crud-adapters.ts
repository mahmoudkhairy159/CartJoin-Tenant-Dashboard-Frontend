import { Observable } from 'rxjs';

import {
  ExportJobDispatch,
  ExportJobStatusResponse,
} from '@domain/models/export-job.model';
import {
  ExportButtonApi,
  SyncExportButtonApi,
} from '@shared/components/export-button/export-button.component';

/**
 * The export slice of a feature API service.
 *
 * `TFilters` is inferred from the service's own `startExport` override — the
 * branch service narrows it to `TenantBranchListQuery` — so the filter getter
 * below is checked against that service's real query type rather than the
 * base class's loose record.
 */
interface ExportCapable<TFilters> {
  startExport(filters?: TFilters): Observable<ExportJobDispatch | undefined>;
  exportStatus(jobId: string): Observable<ExportJobStatusResponse | undefined>;
  downloadExport(jobId: string): Observable<Blob>;
}

/**
 * Binds a feature's API service to the export button's three-method contract.
 *
 * `filters` is read at click time, not at construction, so the export always
 * carries whatever the list is showing right now.
 *
 * ```ts
 * readonly exportApi = exportButtonApi(this.branchesApi, () => this.query());
 * ```
 */
export function exportButtonApi<TFilters>(
  service: ExportCapable<TFilters>,
  filters: () => TFilters,
): ExportButtonApi {
  return {
    start: () => service.startExport(filters()),
    status: (jobId) => service.exportStatus(jobId),
    download: (jobId) => service.downloadExport(jobId),
  };
}

/** The export slice of a feature API service that streams the file directly (C4). */
interface SyncExportCapable<TFilters> {
  exportFile(filters?: TFilters): Observable<Blob>;
}

/**
 * Binds a feature's API service to the synchronous export button's single
 * method, for the ~10 resources whose `GET …/export` streams the file with no
 * job to poll.
 *
 * ```ts
 * readonly exportApi = syncExportButtonApi(this.countriesApi, () => this.query());
 * ```
 */
export function syncExportButtonApi<TFilters>(
  service: SyncExportCapable<TFilters>,
  filters: () => TFilters,
): SyncExportButtonApi {
  return {
    download: () => service.exportFile(filters()),
  };
}
