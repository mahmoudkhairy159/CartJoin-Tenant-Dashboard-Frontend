import { Observable, from, map, of } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ApiResponse } from '@core/models/api-response.model';

/**
 * Reads the JSON envelope hiding inside a failed `responseType: 'blob'`
 * response.
 *
 * A synchronous export asks for a binary file, so the browser hands back the
 * platform's ordinary `{success, statusCode, message}` envelope as an
 * undecoded `Blob` when the request fails. `mapHttpError` cannot decode it —
 * `Blob.text()` is async — so it carries the blob on {@link ApiError.blob} and
 * this resolves it.
 *
 * Resolves the platform's own (already localized) message, or `null` when the
 * body was not a readable JSON envelope, so the caller can fall back to the
 * generic error copy rather than rendering `[object Blob]`.
 */
export function readBlobErrorMessage(error: ApiError): Observable<string | null> {
  const { blob } = error;
  if (!blob) {
    return of(null);
  }

  return from(blob.text()).pipe(
    map((text) => {
      try {
        const parsed: unknown = JSON.parse(text);
        const message =
          typeof parsed === 'object' && parsed !== null
            ? (parsed as Partial<ApiResponse<unknown>>).message
            : undefined;
        return typeof message === 'string' && message !== '' ? message : null;
      } catch {
        // A truncated or non-JSON body is not an exceptional case worth
        // propagating — the caller already knows the request failed.
        return null;
      }
    }),
  );
}
