import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  SeoMeta,
  SeoLocale,
  SeoMetaPayload,
  SeoRedirect,
  SeoRedirectBulkAction,
  SeoRedirectDiagnostics,
  SeoRedirectImportResult,
  SeoRedirectMatch,
  SeoRedirectPayload,
  SeoRobotsValidation,
  SeoSettings,
  SeoSettingsPayload,
  SeoSitemapStatus,
} from '@domain/models/seo.model';
import { SeoRedirectListQuery } from '../models/seo-filters.model';

export interface SeoWriteOptions {
  context?: HttpContext;
}

/**
 * The SEO surface, from `Modules/Seo/routes/tenant-api.php`.
 *
 * Four independent areas, four permission keys, and no shared resource — this
 * is not a CRUD service and does not extend `CrudApiService`.
 *
 * ⚠️ **The meta routes are keyed by an entity-type slug**, not by the enum's
 * integer: `/seo/meta/product/42`. An unrecognised slug is a **404**, so the
 * slug always comes from `seoEntitySlug()` rather than a literal.
 */
@Injectable({ providedIn: 'root' })
export class SeoApiService {
  private readonly api = inject(ApiClient);

  // ------------------------------------------------------------------
  // Redirects — one key covers reading and writing
  // ------------------------------------------------------------------

  listRedirects(query: SeoRedirectListQuery = {}): Observable<Paginated<SeoRedirect> | undefined> {
    return this.api.get<Paginated<SeoRedirect>>('seo/redirects', {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        type: query.type,
        isActive: query.isActive,
      }),
    });
  }

  /**
   * The service collapses redirect chains and refuses loops on every write, so
   * a refusal here is a domain rule rather than a field-level slip.
   */
  createRedirect(
    payload: SeoRedirectPayload,
    options: SeoWriteOptions = {},
  ): Observable<SeoRedirect | undefined> {
    return this.api.post<SeoRedirect>('seo/redirects', payload, options);
  }

  updateRedirect(
    id: number,
    payload: Partial<SeoRedirectPayload>,
    options: SeoWriteOptions = {},
  ): Observable<SeoRedirect | undefined> {
    return this.api.put<SeoRedirect>(`seo/redirects/${id}`, payload, options);
  }

  deleteRedirect(id: number): Observable<void | undefined> {
    return this.api.delete<void>(`seo/redirects/${id}`);
  }

  testRedirect(path: string, options: SeoWriteOptions = {}) {
    return this.api.post<SeoRedirectMatch>('seo/redirects/test', { path }, options);
  }

  exportRedirects(): Observable<Blob> {
    return this.api.getBlob('seo/redirects/export');
  }

  importRedirects(file: File, dryRun: boolean, options: SeoWriteOptions = {}) {
    const body = new FormData();
    body.append('file', file);
    body.append('dry_run', dryRun ? '1' : '0');
    return this.api.post<SeoRedirectImportResult>('seo/redirects/import', body, options);
  }

  bulkRedirects(ids: number[], action: SeoRedirectBulkAction, options: SeoWriteOptions = {}) {
    return this.api.post<{ affected: number }>('seo/redirects/bulk', { ids, action }, options);
  }

  redirectDiagnostics() {
    return this.api.get<SeoRedirectDiagnostics>('seo/redirects/diagnostics');
  }

  // ------------------------------------------------------------------
  // Meta overrides
  // ------------------------------------------------------------------

  listMetaEntities(
    entitySlug: string,
    query: { search?: string; per_page: number },
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>(`seo/meta/entities/${entitySlug}`, {
      params: toQueryParams(query),
    });
  }

  showMeta(entitySlug: string, entityId: number, locale?: SeoLocale): Observable<SeoMeta | undefined> {
    return this.api.get<SeoMeta>(`seo/meta/${entitySlug}/${entityId}`, {
      params: toQueryParams({ locale }),
    });
  }

  updateMeta(
    entitySlug: string,
    entityId: number,
    payload: SeoMetaPayload,
    options: SeoWriteOptions & { locale?: SeoLocale } = {},
  ): Observable<SeoMeta | undefined> {
    const { locale, ...requestOptions } = options;
    return this.api.put<SeoMeta>(`seo/meta/${entitySlug}/${entityId}`, payload, {
      ...requestOptions,
      params: toQueryParams({ locale }),
    });
  }

  // ------------------------------------------------------------------
  // Settings
  // ------------------------------------------------------------------

  showSettings(): Observable<SeoSettings | undefined> {
    return this.api.get<SeoSettings>('seo/settings');
  }

  updateSettings(
    payload: SeoSettingsPayload,
    options: SeoWriteOptions = {},
  ): Observable<SeoSettings | undefined> {
    return this.api.put<SeoSettings>('seo/settings', payload, options);
  }

  validateRobots(value: string | null, options: SeoWriteOptions = {}) {
    return this.api.post<SeoRobotsValidation>(
      'seo/settings/robots/validate',
      { seo_robots_custom: value },
      options,
    );
  }

  // ------------------------------------------------------------------
  // Sitemap
  // ------------------------------------------------------------------

  /**
   * Queues `GenerateSitemapJob` and answers **202 with a message only** — the
   * same work the nightly job does.
   */
  regenerateSitemap(options: SeoWriteOptions = {}): Observable<void | undefined> {
    return this.api.post<void>('seo/sitemap/regenerate', undefined, options);
  }

  sitemapStatus() {
    return this.api.get<SeoSitemapStatus>('seo/sitemap/status');
  }
}
