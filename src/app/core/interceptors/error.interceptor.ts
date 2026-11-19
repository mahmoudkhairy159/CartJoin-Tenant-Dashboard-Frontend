import {
  HttpContextToken,
  HttpErrorResponse,
  HttpEvent,
  HttpHandlerFn,
  HttpInterceptorFn,
  HttpRequest,
} from '@angular/common/http';
import { Injector, inject, runInInjectionContext } from '@angular/core';
import { Observable, catchError, from, of, switchMap, throwError } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { TokenRenewalCoordinator } from '@core/auth/token-renewal.coordinator';
import { TokenStorage } from '@core/auth/token.storage';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { TenantFeatureAccessStore } from '@core/authorization/tenant-feature-access.store';
import { ToastService } from '@core/notifications/toast.service';
import { isApiRequest } from './api-request';
import { isUnauthenticatedAuthPath, withBearerToken } from './auth-token.interceptor';

export const AUTH_RETRY_ATTEMPTED = new HttpContextToken<boolean>(() => false);

/** Opt a request out of the global "you don't have permission" toast on 403. */
export const SKIP_FORBIDDEN_TOAST = new HttpContextToken<boolean>(() => false);

export const errorInterceptor: HttpInterceptorFn = (request, next) => {
  // Static assets must not be mapped to ApiError, toasted, or token-renewed.
  if (!isApiRequest(request)) {
    return next(request);
  }

  const renewal = inject(TokenRenewalCoordinator);
  const session = inject(SessionStore);
  const storage = inject(TokenStorage);

  // Resolved lazily, never at interceptor-construction time: the translation
  // loader fetches its catalogue over HttpClient, so eagerly injecting
  // ToastService (which depends on I18nService) here would make the very first
  // request re-enter a service that is still being constructed — NG0200.
  const injector = inject(Injector);

  return next(request).pipe(
    catchError((error: unknown) => readApiError(error).pipe(switchMap((mapped) => {

      // 403 and 404 are surfaced, never signed out on (FR-016).
      if (mapped.statusCode === 403 && !mapped.feature && !request.context.get(SKIP_FORBIDDEN_TOAST)) {
        notifyForbidden(injector);
      }
      if (mapped.feature || ['capacity_exceeded', 'platform_capacity_exceeded', 'service_restricted', 'marketplace_required'].includes(mapped.code ?? '')) {
        injector.get(TenantFeatureAccessStore).refresh();
      }

      const credential = session.credential() ?? storage.read();
      if (!credential || !shouldRenew(request, mapped)) {
        return throwError(() => mapped);
      }

      return renewal.renew().pipe(
        catchError((renewalError: unknown) => throwError(() => mapHttpError(renewalError))),
        switchMap(() => replayOnce(request, next, session.credential() ?? storage.read())),
      );
    }))),
  );
};

function notifyForbidden(injector: Injector): void {
  runInInjectionContext(injector, () => {
    inject(ToastService).error(inject(I18nService).instant('errors.forbidden.toast'));
  });
}

export function mapHttpError(error: unknown): ApiError {
  if (!(error instanceof HttpErrorResponse)) {
    return {
      statusCode: 0,
      message: 'errors.generic',
    };
  }

  const blob = error.error instanceof Blob ? error.error : undefined;
  const body = isRecord(error.error) ? error.error : {};
  return mapErrorBody(error, body, blob);
}

function readApiError(error: unknown): Observable<ApiError> {
  const mapped = mapHttpError(error);
  if (!(error instanceof HttpErrorResponse) || !mapped.blob) return of(mapped);
  return from(mapped.blob.text().then((text) => {
    const body: unknown = JSON.parse(text);
    return isRecord(body) ? mapErrorBody(error, body, mapped.blob) : mapped;
  })).pipe(catchError(() => of(mapped)));
}

function mapErrorBody(error: HttpErrorResponse, body: Record<string, unknown>, blob?: Blob): ApiError {
  // Falls back to a translation key rather than English prose: this message is
  // rendered directly to the administrator, including in Arabic. A
  // server-authored message is already localized and passes through untouched.
  const message =
    readString(body['message']) ?? (error.status === 0 ? 'errors.offline' : 'errors.generic');
  const retryAfter = readRetryAfter(error);
  const errors =
    readErrors(body['errors']) ?? (error.status === 422 ? readErrors(body['data']) : undefined);
  const detail = isRecord(body['data']) ? body['data'] : {};
  const key = readString(detail['feature']);
  const reason = readString(detail['reason']);
  const code = errors?.['code']?.[0];

  return {
    statusCode: error.status || readNumber(body['statusCode']) || 0,
    message,
    ...(errors ? { errors } : {}),
    ...(code ? { code } : {}),
    ...(key && reason && error.status === 403 ? { feature: { key, reason } } : {}),
    ...(retryAfter !== undefined ? { retryAfter } : {}),
    ...(blob ? { blob } : {}),
  };
}

/**
 * The error interceptor runs last in the chain, so `next` here is the backend —
 * the auth-token and locale interceptors upstream do NOT run again. The bearer
 * header is therefore re-applied from the freshly renewed credential; the
 * Accept-Language header survives on the cloned request.
 */
function replayOnce(
  request: HttpRequest<unknown>,
  next: HttpHandlerFn,
  credential: ReturnType<TokenStorage['read']>,
): Observable<HttpEvent<unknown>> {
  const retried = withBearerToken(
    request.clone({ context: request.context.set(AUTH_RETRY_ATTEMPTED, true) }),
    credential,
  );

  return next(retried).pipe(catchError((error: unknown) =>
    readApiError(error).pipe(switchMap((mapped) => throwError(() => mapped))),
  ));
}

/**
 * Callers must also hold a credential. Without that precondition a 401 arriving
 * after a failed renewal (which already cleared the session) starts a fresh
 * renewal, and a burst of in-flight requests turns into a renewal storm.
 */
function shouldRenew(request: HttpRequest<unknown>, error: ApiError): boolean {
  return (
    error.statusCode === 401 &&
    !request.context.get(AUTH_RETRY_ATTEMPTED) &&
    !isUnauthenticatedAuthPath(request.url) &&
    !request.url.includes('/auth/refresh-token')
  );
}

function readRetryAfter(error: HttpErrorResponse): number | undefined {
  const raw = error.headers?.get('Retry-After');
  if (!raw) {
    return undefined;
  }

  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function readErrors(value: unknown): Record<string, string[]> | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const entries = Object.entries(value).flatMap<[string, string[]]>(([key, messages]) => {
    if (Array.isArray(messages) && messages.every((message) => typeof message === 'string')) {
      return [[key, messages]];
    }

    // Laravel usually sends arrays, but a bare string is a documented outlier.
    return typeof messages === 'string' ? [[key, [messages]]] : [];
  });

  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function readNumber(value: unknown): number | undefined {
  return typeof value === 'number' ? value : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
