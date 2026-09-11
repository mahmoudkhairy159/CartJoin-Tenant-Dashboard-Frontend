import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';

import { PermissionInput, PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';

export const permissionGuard: CanMatchFn = (route) => {
  const session = inject(SessionStore);
  const permissions = inject(PermissionService);
  const router = inject(Router);
  const required = route.data?.['permission'] as PermissionInput;

  return permissions.hasAny(session.tenantAdmin()?.role ?? null, required)
    ? true
    : router.createUrlTree(['/forbidden']);
};
