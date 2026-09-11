import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';

import { hasLiveCredential } from './session-state';

export const guestGuard: CanMatchFn = () => {
  const router = inject(Router);

  return hasLiveCredential() ? router.createUrlTree(['/dashboard']) : true;
};
