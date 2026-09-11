import { inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { CanDeactivateFn } from '@angular/router';
import { Observable, map } from 'rxjs';

import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';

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

  // A Material dialog rather than `window.confirm`: the native prompt cannot be
  // translated, is not RTL-aware, and traps focus outside the application.
  return inject(MatDialog)
    .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
      data: {
        title: 'dialog.unsavedChanges.title',
        body: 'dialog.unsavedChanges.body',
        confirmLabel: 'dialog.unsavedChanges.discard',
        cancelLabel: 'dialog.unsavedChanges.stay',
        destructive: true,
      },
    })
    .afterClosed()
    .pipe(map((confirmed) => confirmed === true));
};
