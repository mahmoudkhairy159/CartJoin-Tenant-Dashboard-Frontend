import { LiveAnnouncer } from '@angular/cdk/a11y';
import { inject, Injectable } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

import { DirectionService } from '@core/i18n/direction.service';
import { ToastComponent, ToastKind } from './toast.component';

@Injectable({ providedIn: 'root' })
class DashboardSnackBar extends MatSnackBar {}

/** Loaded when the first notification needs the overlay and announcement services. */
@Injectable({ providedIn: 'root' })
export class ToastPresenter {
  private readonly snackBar = inject(MatSnackBar, { optional: true }) ?? inject(DashboardSnackBar);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly direction = inject(DirectionService);

  open(message: string, kind: ToastKind): void {
    this.snackBar.openFromComponent(ToastComponent, {
      data: {
        kind,
        message: message,
      },
      // Errors persist until dismissed; confirmations time out.
      duration: kind === 'error' ? undefined : 5000,
      direction: this.direction.isRtl() ? 'rtl' : 'ltr',
      horizontalPosition: 'end',
      verticalPosition: 'bottom',
      panelClass: ['app-toast-shell', `app-toast-shell-${kind}`],
    });
    void this.announcer.announce(message, kind === 'error' ? 'assertive' : 'polite');
  }
}
