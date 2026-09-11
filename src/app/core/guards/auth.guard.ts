import { inject } from '@angular/core';
import { CanMatchFn, Router, UrlSegment } from '@angular/router';

import { hasLiveCredential } from './session-state';

export const authGuard: CanMatchFn = (_route, segments) => {
  const router = inject(Router);

  if (hasLiveCredential()) {
    return true;
  }

  return router.createUrlTree(['/auth/login'], {
    queryParams: { returnUrl: attemptedUrl(segments) },
  });
};

function attemptedUrl(segments: UrlSegment[]): string {
  const path = segments.map((segment) => segment.path).join('/');
  return path ? `/${path}` : '/dashboard';
}
