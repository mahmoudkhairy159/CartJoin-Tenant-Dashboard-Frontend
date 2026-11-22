import { HttpClient, HttpContext, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { normalizePaginationEnvelope } from '@cartjoin/dashboard-core/pagination';
import { Observable, map, tap } from 'rxjs';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '@core/models/api-response.model';
import { ApiResponseMessageStore } from '@core/notifications/api-response-message-store';

interface ApiClientRequestOptions {
  body?: unknown;
  headers?: HttpHeaders | Record<string, string | string[]>;
  params?:
    HttpParams | Record<string, string | number | boolean | readonly (string | number | boolean)[]>;
  context?: HttpContext;
}

export interface ApiResult<T> {
  data: T | undefined;
  headers: HttpHeaders;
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
    return this.requestWithResponse<T>(method, path, options).pipe(map((response) => response.data));
  }

  requestWithResponse<T>(
    method: string,
    path: string,
    options: ApiClientRequestOptions = {},
  ): Observable<ApiResult<T>> {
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
        map((response) => ({
          data: this.unwrap<T>(response.body, response.status),
          headers: response.headers,
        })),
      );
  }

  unwrap<T>(body: ApiResponse<unknown> | null, _statusCode = 200): T | undefined {
    if (body === null || body === undefined) {
      return undefined;
    }

    if (!('data' in body)) {
      return undefined;
    }

    return normalizePaginationEnvelope(body.data) as T | undefined;
  }

  private rememberMutationMessage(method: string, body: ApiResponse<unknown> | null): void {
    if (method.toUpperCase() === 'GET' || body?.success === false) {
      return;
    }
    this.messages.remember(body?.message);
  }

  private toUrl(path: string): string {
    if (/^https?:\/\//i.test(path)) {
      return path;
    }

    return `${this.baseUrl}/${path.replace(/^\//, '')}`;
  }
}
