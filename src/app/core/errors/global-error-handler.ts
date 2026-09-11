import { ErrorHandler, Injectable, inject } from '@angular/core';

import { ToastService } from '@core/notifications/toast.service';

@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  private readonly toast = inject(ToastService);

  handleError(error: unknown): void {
    console.error(error);

    // Unknown runtime/browser failures are diagnostics, not actionable user
    // feedback. Toasting every one created a false "Something went wrong"
    // message after a successful hard refresh. Unhandled API errors remain
    // user-facing because they carry a server-authored message.
    if (isApiErrorLike(error)) {
      this.toast.error(error.message);
    }
  }
}

function isApiErrorLike(error: unknown): error is { statusCode: number; message: string } {
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { statusCode?: unknown }).statusCode === 'number' &&
    typeof (error as { message?: unknown }).message === 'string'
  );
}
