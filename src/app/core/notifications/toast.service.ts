import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Injectable, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

import { DirectionService } from '@core/i18n/direction.service';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiResponseMessageStore } from './api-response-message-store';
import { ToastComponent, ToastKind } from './toast.component';

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly snackBar = inject(MatSnackBar);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly direction = inject(DirectionService);
  private readonly i18n = inject(I18nService);
  private readonly apiMessages = inject(ApiResponseMessageStore);

  success(message: string): void {
    this.open(message, 'success');
  }

  error(message: string): void {
    this.open(message, 'error');
  }

  info(message: string): void {
    this.open(message, 'info');
  }

  private open(message: string, kind: ToastKind): void {
    // `instant` returns the input unchanged when it is not a known key, so a
    // server-authored message survives while our own keys get translated.
    const fallbackMessage = this.i18n.instant(message);
    const translatedMessage =
      kind === 'success' ? this.apiMessages.consume(fallbackMessage) : fallbackMessage;
    this.snackBar.openFromComponent(ToastComponent, {
      data: {
        kind,
        message: translatedMessage,
      },
      // Errors are assertive and persist until dismissed, so they are never missed.
      duration: kind === 'error' ? undefined : 5000,
      direction: this.direction.isRtl() ? 'rtl' : 'ltr',
      horizontalPosition: 'end',
      verticalPosition: 'bottom',
      panelClass: ['app-toast-shell', `app-toast-shell-${kind}`],
    });
    void this.announcer.announce(translatedMessage, kind === 'error' ? 'assertive' : 'polite');
  }
}
