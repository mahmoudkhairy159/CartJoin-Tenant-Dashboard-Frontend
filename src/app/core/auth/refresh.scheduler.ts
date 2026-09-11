import { DestroyRef, Injectable, inject } from '@angular/core';
import { Observable, take } from 'rxjs';

/**
 * Largest delay `setTimeout` accepts. Anything above 2^31-1 ms (~24.8 days)
 * overflows the 32-bit signed value and fires almost immediately.
 */
const MAX_TIMEOUT_MS = 2_147_483_647;

/** Renew this long before the credential actually expires. */
const RENEWAL_LEAD_MS = 120_000;

@Injectable({ providedIn: 'root' })
export class RefreshScheduler {
  private readonly destroyRef = inject(DestroyRef);
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.cancel());
  }

  schedule(expiresAt: number, refresh: () => Observable<unknown>): void {
    this.cancel();
    this.arm(expiresAt, refresh);
  }

  cancel(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  /**
   * Arms the timer, re-arming in chunks for expiries beyond the `setTimeout`
   * ceiling.
   *
   * This matters in practice: the backend issues 30-day credentials
   * (`expires_in_minutes: 43200` ≈ 2.59e9 ms), which overflows the ceiling. The
   * previous single-shot timer therefore fired the moment a credential was
   * stored — renewing immediately after sign-in, which issued another 30-day
   * credential, which fired immediately again. Because the backend versions
   * tokens, that loop invalidated the session and every subsequent request came
   * back 401.
   */
  private arm(expiresAt: number, refresh: () => Observable<unknown>): void {
    const remainingMs = Math.max(0, expiresAt - Date.now() - RENEWAL_LEAD_MS);
    const delayMs = Math.min(remainingMs, MAX_TIMEOUT_MS);

    this.timer = setTimeout(() => {
      this.timer = null;

      if (delayMs < remainingMs) {
        this.arm(expiresAt, refresh);
        return;
      }

      refresh()
        .pipe(take(1))
        .subscribe({ error: () => undefined });
    }, delayMs);
  }
}
