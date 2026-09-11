import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';

import { PasswordRecoveryStore, RecoveryStep } from '@core/auth/password-recovery.store';

export function recoveryStepGuard(step: RecoveryStep): CanMatchFn {
  return () => {
    const recovery = inject(PasswordRecoveryStore);
    const router = inject(Router);

    return recovery.canAccess(step) ? true : router.createUrlTree(['/auth/forgot-password']);
  };
}
