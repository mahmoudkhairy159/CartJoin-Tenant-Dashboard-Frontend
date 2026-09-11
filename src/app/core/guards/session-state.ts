import { inject } from '@angular/core';

import { SessionStore } from '@core/auth/session.store';
import { TokenStorage } from '@core/auth/token.storage';

/**
 * Whether the session is still revivable.
 *
 * Deliberately keyed on `refreshableUntil`, not `expiresAt`. Access tokens live
 * for an hour, so an expired one is the normal state for anyone returning after
 * lunch — the interceptor renews it against the refresh window and the request
 * proceeds. Gating on `expiresAt` here would bounce those administrators to the
 * sign-in screen despite a session that is good for another fortnight.
 *
 * An expiry check is still required: without one, a long-dead credential in
 * storage admits the administrator to the dashboard where every call then 401s.
 *
 * Must be called from an injection context.
 */
export function hasLiveCredential(now = Date.now()): boolean {
  const credential = inject(SessionStore).credential() ?? inject(TokenStorage).read();

  return credential !== null && credential.refreshableUntil > now;
}
