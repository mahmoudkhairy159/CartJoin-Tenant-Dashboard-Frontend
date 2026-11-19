import { HttpClient, HttpContext, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, tap } from 'rxjs';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '@core/models/api-response.model';
import { Paginated } from '@core/models/paginated.model';
import { ApiResponseMessageStore } from '@core/notifications/api-response-message-store';

interface ApiClientRequestOptions {
  body?: unknown;
  headers?: HttpHeaders | Record<string, string | string[]>;
  params?:
    HttpParams | Record<string, string | number | boolean | readonly (string | number | boolean)[]>;
  context?: HttpContext;
}

@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);
  private readonly messages = inject(ApiResponseMessageStore);
  private readonly baseUrl = environment.apiBaseUrl.replace(/\/$/, '');

  get<T>(
    path: string,
    options: Omit<ApiClientRequestOptions, 'body'> = {},
  ): Observable<T | undefined> {
    return this.request<T>('GET', path, options);
  }

  getBlob(path: string, options: Omit<ApiClientRequestOptions, 'body'> = {}): Observable<Blob> {
    return this.http.get(this.toUrl(path), {
      context: options.context,
      headers: options.headers,
      params: options.params,
      responseType: 'blob',
    });
  }

  post<T>(
    path: string,
    body?: unknown,
    options: Omit<ApiClientRequestOptions, 'body'> = {},
  ): Observable<T | undefined> {
    return this.request<T>('POST', path, { ...options, body });
  }

  put<T>(
    path: string,
    body?: unknown,
    options: Omit<ApiClientRequestOptions, 'body'> = {},
  ): Observable<T | undefined> {
    return this.request<T>('PUT', path, { ...options, body });
  }

  patch<T>(
    path: string,
    body?: unknown,
    options: Omit<ApiClientRequestOptions, 'body'> = {},
  ): Observable<T | undefined> {
    return this.request<T>('PATCH', path, { ...options, body });
  }

  delete<T>(
    path: string,
    options: Omit<ApiClientRequestOptions, 'body'> = {},
  ): Observable<T | undefined> {
    return this.request<T>('DELETE', path, options);
  }

  request<T>(
    method: string,
    path: string,
    options: ApiClientRequestOptions = {},
  ): Observable<T | undefined> {
    return this.http
      .request<ApiResponse<unknown>>(method, this.toUrl(path), {
        body: options.body,
        context: options.context,
        headers: options.headers,
        observe: 'response',
        params: options.params,
      })
      .pipe(
        tap((response) => this.rememberMutationMessage(method, response.body)),
        map((response) => this.unwrap<T>(response.body, response.status)),
      );
  }

  unwrap<T>(body: ApiResponse<unknown> | null, statusCode = 200): T | undefined {
    if (body === null || body === undefined) {
      return undefined;
    }

    if (!('data' in body)) {
      return undefined;
    }

    return this.normalizeData<T>(body.data, statusCode);
  }

  private rememberMutationMessage(method: string, body: ApiResponse<unknown> | null): void {
    if (method.toUpperCase() === 'GET' || body?.success === false) {
      return;
    }
    this.messages.remember(body?.message);
  }

  private normalizeData<T>(data: unknown, _statusCode: number): T | undefined {
    if (data === undefined) {
      return undefined;
    }

    if (isRecord(data)) {
      // Three envelopes in the wild: `pagination` (C1, 197 collections),
      // `items` + partial `pagination` (loyalty risk alerts, notifications),
      // and `meta` (commissions, commission adjustments, settlements, payouts).
      const block = isPagination(data['pagination'])
        ? data['pagination']
        : isPagination(data['meta'])
          ? data['meta']
          : undefined;

      if (block) {
        const dataItems = data['data'];
        const itemItems = data['items'];
        const items = Array.isArray(dataItems)
          ? dataItems
          : Array.isArray(itemItems)
            ? itemItems
            : undefined;

        if (items !== undefined) {
          const { data: _data, items: _items, pagination: _pagination, meta: _meta, ...metadata } = data;
          return {
            ...metadata,
            items,
            pagination: normalizePagination(block, items.length),
          } satisfies Paginated<unknown> as T;
        }
      }
    }

    return data as T;
  }

  private toUrl(path: string): string {
    if (/^https?:\/\//i.test(path)) {
      return path;
    }

    return `${this.baseUrl}/${path.replace(/^\//, '')}`;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Some endpoints (e.g. inventory balances) emit `total_pages` instead of
 * `last_page` and omit `from`/`to` entirely; loyalty risk alerts and the wallet
 * reconciliation queue additionally omit `per_page`. Accept every shape —
 * `total`, `current_page` and a last-page figure are the irreducible core.
 */
function isPagination(value: unknown): value is Record<string, unknown> {
  return (
    isRecord(value) &&
    typeof value['total'] === 'number' &&
    typeof value['current_page'] === 'number' &&
    (typeof value['per_page'] === 'number' ||
      value['per_page'] === null ||
      value['per_page'] === undefined) &&
    (typeof value['last_page'] === 'number' || typeof value['total_pages'] === 'number') &&
    (typeof value['from'] === 'number' || value['from'] === null || value['from'] === undefined) &&
    (typeof value['to'] === 'number' || value['to'] === null || value['to'] === undefined)
  );
}

/**
 * `fallbackPerPage` covers the blocks that omit `per_page`; it is the number of
 * rows actually returned, which is right on every page but the last. Services
 * whose endpoint omits the field should overwrite it with the size they asked
 * for — see `withRequestedPageSize()`.
 */
function normalizePagination(
  value: Record<string, unknown>,
  fallbackPerPage: number,
): Paginated<unknown>['pagination'] {
  return {
    total: value['total'] as number,
    per_page: (value['per_page'] as number | null | undefined) ?? fallbackPerPage,
    current_page: value['current_page'] as number,
    last_page: (value['last_page'] as number | undefined) ?? (value['total_pages'] as number),
    from: (value['from'] as number | null | undefined) ?? null,
    to: (value['to'] as number | null | undefined) ?? null,
  };
}
