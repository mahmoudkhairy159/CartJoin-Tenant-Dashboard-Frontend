import { DestroyRef, Injectable, Injector, inject } from '@angular/core';

import { I18nService } from '@core/i18n/i18n.service';
import { ApiResponseMessageStore } from './api-response-message-store';
import type { ToastKind } from './toast.component';

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly lifetime = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly apiMessages = inject(ApiResponseMessageStore);

  success(message: string): void {
    void this.open(message, 'success');
  }

  error(message: string): void {
    void this.open(message, 'error');
  }

  info(message: string): void {
    void this.open(message, 'info');
  }

  private async open(message: string, kind: ToastKind): Promise<void> {
    // `instant` returns the input unchanged when it is not a known key, so a
    // server-authored message survives while our own keys get translated.
    const fallbackMessage = this.i18n.instant(message);
    const translatedMessage =
      kind === 'success' ? this.apiMessages.consume(fallbackMessage) : fallbackMessage;
    try {
      const { ToastPresenter } = await import('./toast-presenter.service');
      if (this.lifetime.destroyed) return;
      this.injector.get(ToastPresenter).open(translatedMessage, kind);
    } catch {
      // A missing overlay chunk must not silence an error or a save confirmation.
      if (!this.lifetime.destroyed) window.alert(translatedMessage);
    }
  }
}
