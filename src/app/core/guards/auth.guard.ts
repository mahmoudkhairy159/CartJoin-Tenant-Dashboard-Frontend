import { inject } from '@angular/core';
import { CanMatchFn, Router, UrlSegment } from '@angular/router';

import { hasLiveCredential } from './session-state';

export const authGuard: CanMatchFn = (_route, segments) => {
  const router = inject(Router);

  if (hasLiveCredential()) {
    return true;
  }

  const returnUrl = attemptedUrl(router, segments);
  const workspace = router.parseUrl(returnUrl).queryParams['workspace'];
  return router.createUrlTree(['/auth/login'], {
    queryParams: {
      returnUrl,
      ...(typeof workspace === 'string' && /^[a-z0-9-]{1,100}$/i.test(workspace) ? { workspace } : {}),
    },
  });
};

/**
 * The URL to come back to after signing in, query string included.
 *
 * `canMatch` only receives the path segments, so joining them dropped the
 * query: `/orders?status=pending&page=3` came back as `/orders`, and a reader
 * who had shared a filtered list lost the filter at the login gate. The
 * navigation in flight carries the full parsed URL, so it is read from there;
 * the segments remain as a fallback for a guard run outside a navigation.
 *
 * Only a same-origin path is ever returned. The serialised tree always starts
 * with a single `/`, but the check stays explicit so a protocol-relative
 * `//host` can never reach the login page's redirect.
 */
function attemptedUrl(router: Router, segments: UrlSegment[]): string {
  const inFlight = router.getCurrentNavigation()?.extractedUrl;
  const url = inFlight ? router.serializeUrl(inFlight) : joinSegments(segments);

  if (!url || url === '/' || !url.startsWith('/') || /^\/[/\\]/.test(url)) {
    return '/dashboard';
  }

  return url;
}

function joinSegments(segments: UrlSegment[]): string {
  const path = segments.map((segment) => segment.path).join('/');
  return path ? `/${path}` : '';
}
