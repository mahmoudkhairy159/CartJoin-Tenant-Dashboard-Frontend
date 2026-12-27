import { Injector, inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { Observable, catchError, from, of, switchMap } from 'rxjs';

import { ToastService } from '@core/notifications/toast.service';

export interface CanLeaveWithUnsavedChanges {
  hasUnsavedChanges(): boolean | Observable<boolean>;
}

export const unsavedChangesGuard: CanDeactivateFn<CanLeaveWithUnsavedChanges> = (component) => {
  const hasUnsavedChanges = component.hasUnsavedChanges();

  if (hasUnsavedChanges instanceof Observable) {
    return hasUnsavedChanges;
  }

  if (!hasUnsavedChanges) {
    return true;
  }

  const injector = inject(Injector);
  return from(import('./unsaved-changes-dialog')).pipe(
    switchMap(({ confirmUnsavedChanges }) => confirmUnsavedChanges(injector)),
    catchError(() => {
      // Without a usable confirmation dialog, keep the draft on screen.
      injector.get(ToastService).error('errors.offline');
      return of(false);
    }),
  );
};
