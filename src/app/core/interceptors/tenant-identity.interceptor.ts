import { HttpInterceptorFn } from '@angular/common/http';

import { AUTH_WORKSPACE } from '@core/auth/workspace-auth-context';
import { environment } from '../../../environments/environment';
import { isApiRequest } from './api-request';
import { isUnauthenticatedAuthPath } from './auth-token.interceptor';

/** Selects a workspace for pre-token authentication. The JWT scopes every signed-in request. */
export const tenantIdentityInterceptor: HttpInterceptorFn = (request, next) => {
  if (!isApiRequest(request) || !isUnauthenticatedAuthPath(request.url)) {
    return next(request);
  }

  const workspace = request.context.get(AUTH_WORKSPACE);
  const configuredTenant = environment.tenantId;
  if (workspace) {
    return next(request.clone({ setHeaders: { 'X-Tenant-Code': workspace } }));
  }

  return configuredTenant == null
    ? next(request)
    : next(request.clone({ setHeaders: { 'X-Tenant-ID': String(configuredTenant) } }));
};
