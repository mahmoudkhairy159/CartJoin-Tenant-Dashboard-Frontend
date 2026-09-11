import { DestroyRef, Signal, inject, signal } from '@angular/core';

export interface Cooldown {
  /** Seconds left before the throttled action may be retried; 0 when idle. */
  readonly remaining: Signal<number>;
  /** Start (or restart) the countdown. A non-positive value clears it. */
  start(seconds: number): void;
  stop(): void;
}

/**
 * Shared `Retry-After` countdown for the four throttled endpoints (login,
 * forgot-password, resend-otp-code, verify-otp-code). Ticks down once a second
 * and tears itself down with the injection context.
 *
 * Must be called from an injection context.
 */
export function createCooldown(): Cooldown {
  const destroyRef = inject(DestroyRef);
  const remaining = signal(0);
  let timer: ReturnType<typeof setInterval> | null = null;

  const stop = (): void => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };

  destroyRef.onDestroy(stop);

  return {
    remaining: remaining.asReadonly(),
    stop: () => {
      stop();
      remaining.set(0);
    },
    start: (seconds: number) => {
      stop();
      if (!Number.isFinite(seconds) || seconds <= 0) {
        remaining.set(0);
        return;
      }

      remaining.set(Math.ceil(seconds));
      timer = setInterval(() => {
        remaining.update((value) => {
          const next = Math.max(0, value - 1);
          if (next === 0) {
            stop();
          }
          return next;
        });
      }, 1000);
    },
  };
}
