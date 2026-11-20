import { HttpContext } from '@angular/common/http';
import { Observable, map, throwError } from 'rxjs';

import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { ApiClient } from './api-client.service';
import {
  parseExportJobDispatch,
  parseExportJobStatusResponse,
  parseImportDispatch,
  parseImportPreviewDispatch,
} from './export-payloads';
import { QueryParamValue, toQueryParams } from './query-params.util';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  ExportJobDispatch,
  ExportJobStatusResponse,
  ImportDispatch,
  ImportPreviewDispatch,
} from '@domain/models/export-job.model';

/**
 * The HTTP verb a resource uses for `toggle-is-active`. Verified against the
 * module route files: PATCH on 9 resources, PUT on 3 (Tenants/Vendors), POST on
 * 1 — see CLAUDE.md hard rule 13. Declaring it per service means the
 * irregularity is encoded once instead of rediscovered per feature.
 */
export type ToggleActiveVerb = 'PATCH' | 'PUT' | 'POST';

/** Rejects a file before an upload is attempted; returns an i18n key or `null`. */
export type ImportFileValidator = (file: File) => string | null;

export interface CrudApiOptions {
  readonly toggleActiveVerb?: ToggleActiveVerb;
  readonly toggleActivePath?: string;
  readonly importFileValidator?: ImportFileValidator;
}

export interface ImportPayload {
  file: File;
  chunk_size?: number;
  override?: 0 | 1;
}

export abstract class CrudApiService<
  TResource extends object,
  TId extends string | number = number,
  TListResource extends object = TResource,
> {
  protected constructor(
    protected readonly api: ApiClient,
    protected readonly resourcePath: string,
    protected readonly options: CrudApiOptions = {},
  ) {}

  list(
    filters: Record<string, QueryParamValue> = {},
  ): Observable<Paginated<TListResource> | undefined> {
    return this.api.get<Paginated<TListResource>>(this.resourcePath, {
      params: toQueryParams(filters),
    });
  }

  /**
   * The `GET /list-dropdown` companion every selectable resource exposes
   * (17 routes across 12 modules), used to populate `entity-select` options.
   */
  listDropdown(search?: string, perPage = 100, page?: number): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>(`${this.resourcePath}/list-dropdown`, {
      params: toQueryParams({ search, per_page: perPage, page }),
    });
  }

  show(id: TId, options: { context?: HttpContext } = {}): Observable<TResource | undefined> {
    return this.api.get<TResource>(`${this.resourcePath}/${id}`, options);
  }

  create(payload: Partial<TResource> | FormData): Observable<TResource | undefined> {
    return this.api.post<TResource>(this.resourcePath, payload);
  }

  update(id: TId, payload: Partial<TResource>): Observable<TResource | undefined> {
    return this.api.put<TResource>(`${this.resourcePath}/${id}`, payload);
  }

  updateMultipart(
    id: TId,
    formData: FormData,
    options: { context?: HttpContext } = {},
  ): Observable<TResource | undefined> {
    formData.set('_method', 'PUT');
    return this.api.post<TResource>(`${this.resourcePath}/${id}`, formData, options);
  }

  destroy(id: TId): Observable<void | undefined> {
    return this.api.delete<void>(`${this.resourcePath}/${id}`);
  }

  /** Flips `is_active` using this resource's declared verb (rule 13). */
  toggleActive(id: TId): Observable<void | undefined> {
    const path = `${this.resourcePath}/${id}/${this.options.toggleActivePath ?? 'toggle-is-active'}`;
    return this.api.request<void>(this.options.toggleActiveVerb ?? 'PATCH', path);
  }

  // --- Async export (C4: 202 + poll + download) ---

  startExport(
    filters: Record<string, QueryParamValue> = {},
  ): Observable<ExportJobDispatch | undefined> {
    return this.api
      .post<unknown>(`${this.resourcePath}/export`, undefined, {
        params: toQueryParams(filters),
      })
      .pipe(map(parseExportJobDispatch));
  }

  /**
   * Background poll — explicitly opted out of the global loading bar.
   *
   * `SKIP_GLOBAL_LOADING` existed but had no caller: every 3-second status poll
   * was incrementing `LoadingService`, so a queued export pulsed the top-of-page
   * bar for its whole life and made unrelated navigation look like it was
   * loading. Polling reports its own progress inline (`export-button`, Job
   * Center `aria-live` region); it must not hijack the app-wide indicator.
   */
  exportStatus(jobId: string): Observable<ExportJobStatusResponse | undefined> {
    return this.api
      .get<unknown>(`${this.resourcePath}/export/${jobId}/status`, {
        context: backgroundPollContext(),
      })
      .pipe(map(parseExportJobStatusResponse));
  }

  downloadExport(jobId: string): Observable<Blob> {
    return this.api.getBlob(`${this.resourcePath}/export/${jobId}/download`);
  }

  /** Synchronous export (C4): `GET /export` streams the file directly. */
  downloadSyncExport(filters: Record<string, QueryParamValue> = {}): Observable<Blob> {
    return this.api.getBlob(`${this.resourcePath}/export`, {
      params: toQueryParams(filters),
    });
  }

  // --- Async import ---

  startImport(payload: ImportPayload): Observable<ImportDispatch | undefined> {
    return this.withValidatedFile(payload, () =>
      this.api
        .post<unknown>(`${this.resourcePath}/import`, toImportFormData(payload))
        .pipe(map(parseImportDispatch)),
    );
  }

  startImportValidation(payload: ImportPayload): Observable<ImportPreviewDispatch | undefined> {
    return this.withValidatedFile(payload, () =>
      this.api
        .post<unknown>(`${this.resourcePath}/import/validate`, toImportFormData(payload))
        .pipe(map(parseImportPreviewDispatch)),
    );
  }

  /** Background poll — see {@link exportStatus} for why the loading bar is skipped. */
  importValidationStatus(jobId: string): Observable<ExportJobStatusResponse | undefined> {
    return this.api
      .get<unknown>(`${this.resourcePath}/import/validate/${jobId}/status`, {
        context: backgroundPollContext(),
      })
      .pipe(map(parseExportJobStatusResponse));
  }

  /**
   * Enforces the client-side file rules before a byte is uploaded, surfacing a
   * rejection as the same 422 shape the backend would return so callers have
   * one error path.
   */
  private withValidatedFile<TResult>(
    payload: ImportPayload,
    request: () => Observable<TResult>,
  ): Observable<TResult> {
    const message = this.options.importFileValidator?.(payload.file);
    return message ? throwError(() => importFileApiError(message)) : request();
  }
}

/**
 * The `HttpContext` every repeated background poll carries. Shared so the four
 * poll sites (standard export status, import validation status, and the two
 * report-export equivalents) cannot drift apart.
 */
export function backgroundPollContext(): HttpContext {
  return new HttpContext().set(SKIP_GLOBAL_LOADING, true);
}

function toImportFormData(payload: ImportPayload): FormData {
  const formData = new FormData();
  formData.append('file', payload.file);

  if (payload.chunk_size !== undefined) {
    formData.append('chunk_size', String(payload.chunk_size));
  }

  if (payload.override !== undefined) {
    formData.append('override', payload.override === 1 ? '1' : '0');
  }

  return formData;
}

function importFileApiError(message: string): ApiError {
  return {
    statusCode: 422,
    message,
    errors: {
      file: [message],
    },
  };
}
