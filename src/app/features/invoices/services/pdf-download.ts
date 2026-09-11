import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { PdfResult } from './invoices-api.service';

export interface PdfDownloader {
  /** The id currently being fetched, so a row can disable its own button. */
  readonly busyId: ReturnType<typeof signal<number | null>>;
  download(id: number, request: Observable<PdfResult>, filename: string): void;
}

/**
 * Fetch a PDF and save it.
 *
 * Shared by the invoice list, the invoice detail page and the credit-note list,
 * all of which face the same two wrinkles:
 *
 * - **It has to be fetched, not linked.** The bearer token is added by an
 *   interceptor, so a browser tab pointed at the URL would arrive without it.
 * - **The route has two shapes.** A generated PDF streams as a file; one that
 *   has not been generated yet answers 202 with JSON. The service turns that
 *   into `{ ready: false }`, and this reports it as "not ready yet" rather than
 *   saving a JSON file with a `.pdf` name.
 */
export function createPdfDownloader(): PdfDownloader {
  const toast = inject(ToastService);
  const destroyRef = inject(DestroyRef);
  const busyId = signal<number | null>(null);

  return {
    busyId,
    download(id, request, filename) {
      if (busyId() !== null) {
        return;
      }
      busyId.set(id);

      request.pipe(takeUntilDestroyed(destroyRef)).subscribe({
        next: (result) => {
          busyId.set(null);
          if (!result.ready) {
            toast.info('invoices.pdf.notReady');
            return;
          }
          saveBlob(result.blob, filename);
        },
        error: (error: ApiError) => {
          busyId.set(null);
          toast.error(error.message || 'invoices.pdf.errors.failed');
        },
      });
    },
  };
}

function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
