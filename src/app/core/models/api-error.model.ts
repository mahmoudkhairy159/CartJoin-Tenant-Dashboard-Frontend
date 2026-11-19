export interface ApiError {
  statusCode: number;
  message: string;
  errors?: Record<string, string[]>;
  retryAfter?: number;
  code?: string;
  feature?: { key: string; reason: string };
  /**
   * The undecoded response body of a failed `responseType: 'blob'` request.
   *
   * Synchronous exports answer 400 with an ordinary JSON envelope, but because
   * the request asked for a blob the browser hands that JSON back as a `Blob`.
   * Reading it requires an async `text()` call, which the error mapper cannot
   * do, so the blob is carried through instead of being discarded and the
   * caller parses it. `message` on such an error is the generic fallback until
   * the caller does.
   */
  blob?: Blob;
}
