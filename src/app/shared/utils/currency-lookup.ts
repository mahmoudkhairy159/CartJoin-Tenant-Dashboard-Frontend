import { Injectable, signal } from '@angular/core';
import { Observable, catchError, map, shareReplay, take, tap, throwError } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { CurrencyLookupService } from '@features/currencies/services/currency-lookup.service';

/**
 * Reactive, session-scoped projection of the existing cached currency codes.
 * Resources with only `currency_id` share the catalogue request and update
 * when it resolves. The dropdown only contains translated names, not codes.
 * Missing/blank codes stay undefined so callers can retain an honest fallback.
 */
@Injectable({ providedIn: 'root' })
export class CurrencyLookup {
  private entries: ReadonlyMap<number, string> = new Map();
  private readonly revisionSignal = signal(0);
  private request$?: Observable<void>;
  private sessionToken?: string;

  constructor(
    private readonly currencies: CurrencyLookupService,
    private readonly session: SessionStore,
  ) {}

  codeFor(id: number | null | undefined): string | undefined {
    if (typeof id !== 'number') {
      return undefined;
    }
    this.ensureLoaded();
    this.revisionSignal();
    return this.entries.get(id)?.trim() || undefined;
  }

  private ensureLoaded(): void {
    const token = this.session.credential()?.token;
    if (token !== this.sessionToken) {
      this.sessionToken = token;
      this.entries = new Map();
      this.request$ = undefined;
      this.currencies.invalidate();
      // No `revisionSignal` bump here — see the same note in `TenantLookup`.
      // `codeFor` is called from templates, so the first call after a sign-in
      // runs inside the render pass, and a signal write there throws NG0600.
      // The replacement request's `tap` bumps asynchronously instead.
    }

    this.request$ ??= this.currencies.codes().pipe(
      tap((codes) => {
        this.entries = codes;
        this.revisionSignal.update((value) => value + 1);
      }),
      map(() => undefined),
      catchError((error: unknown) => {
        this.request$ = undefined;
        return throwError(() => error);
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    // The cached catalogue emits once; make that finite lifecycle explicit.
    this.request$.pipe(take(1)).subscribe({ error: () => undefined });
  }
}
