/**
 * A fresh idempotency token for one submission.
 *
 * Several money-moving routes on this guard require the caller to supply one —
 * refunds, gift-card issues and gift-card adjustments — so the server can
 * recognise a retry rather than charging or crediting twice. The client is the
 * only place that knows whether two requests are the same intent, which is why
 * the key is generated here and not server-side.
 *
 * `crypto.randomUUID` is available in every browser this app targets; the
 * fallback exists for test environments that stub `crypto` without it.
 */
export function newIdempotencyKey(): string {
  const cryptoApi = globalThis.crypto as Crypto | undefined;
  if (cryptoApi?.randomUUID) {
    return cryptoApi.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
