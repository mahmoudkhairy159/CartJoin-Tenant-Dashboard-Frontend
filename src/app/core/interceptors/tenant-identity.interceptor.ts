import { HttpInterceptorFn } from '@angular/common/http';

import { environment } from '../../../environments/environment';
import { isApiRequest } from './api-request';
import { isUnauthenticatedAuthPath } from './auth-token.interceptor';

/**
 * Names the store on the five requests that happen **before** a token exists.
 *
 * This is the one and only exception to the rule that this surface never sends
 * a tenant scope, and it exists because of a genuine chicken-and-egg:
 * everywhere else the acting tenant is a claim inside the JWT, but sign-in and
 * password recovery run without one. `Modules/Auth/App/Traits/ResolvesTenantAuthContext`
 * therefore resolves the tenant from one of two places, in order:
 *
 * 1. an `X-Tenant-ID` header, or
 * 2. the request's **subdomain**, matched case-insensitively against `tenants.code`.
 *
 * With neither, it throws `TenantNotResolvable` and sign-in fails outright.
 * Verified against the deployed API: `POST /auth/login` with no header answers
 * 500, and the same request with `X-Tenant-ID: 1` answers the expected 401 for
 * bad credentials.
 *
 * So the header is needed only when the dashboard is **not** served from a
 * tenant subdomain. Deploy at `<code>.example.com` and the backend resolves the
 * store from the hostname, `environment.tenantId` stays null, and nothing is
 * sent. Deploy at a shared hostname and the deployment must say which store it
 * serves.
 *
 * It applies to exactly the five unauthenticated auth paths — the same set the
 * bearer token is withheld from, which is not a coincidence: those are the
 * requests with no token to read a claim from. Every other request on this
 * surface still carries no tenant scope of any kind, and
 * `no-tenant-scope.spec.ts` holds that line.
 */
export const tenantIdentityInterceptor: HttpInterceptorFn = (request, next) => {
  const tenantId = environment.tenantId;

  if (
    tenantId === null ||
    tenantId === undefined ||
    !isApiRequest(request) ||
    !isUnauthenticatedAuthPath(request.url)
  ) {
    return next(request);
  }

  return next(request.clone({ setHeaders: { 'X-Tenant-ID': String(tenantId) } }));
};
