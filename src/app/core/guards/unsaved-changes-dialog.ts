import { Injectable, Injector } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Observable, map } from 'rxjs';

import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';

@Injectable({ providedIn: 'root' })
class RouteDialog extends MatDialog {}

/** Guards run in a route injector, independently of the active component's providers. */
export function confirmUnsavedChanges(injector: Injector): Observable<boolean> {
  const dialog = injector.get(MatDialog, null) ?? injector.get(RouteDialog);
  return dialog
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
}
