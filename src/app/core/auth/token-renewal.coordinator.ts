import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, shareReplay, throwError } from 'rxjs';

import { AuthService } from './auth.service';
import { SessionCredential } from './auth.models';

/**
 * Owns the reactive half of the session lifecycle: N concurrent 401s share one
 * renewal, and a failed renewal ends the session exactly once no matter how
 * many requests were waiting on it.
 *
 * This is a service rather than module state so that it is scoped to the
 * injector — module-level mutable state leaks between tests and between
 * bootstrapped applications.
 */
@Injectable({ providedIn: 'root' })
export class TokenRenewalCoordinator {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private inFlight: Observable<SessionCredential> | null = null;

  renew(): Observable<SessionCredential> {
    this.inFlight ??= this.auth.refreshToken().pipe(
      catchError((error: unknown) => {
        this.endSession();
        return throwError(() => error);
      }),
      finalize(() => {
        this.inFlight = null;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    return this.inFlight;
  }

  private endSession(): void {
    const returnUrl = this.router.url && this.router.url !== '/' ? this.router.url : '/dashboard';
    this.auth.clearSession();
    void this.router.navigate(['/auth/login'], { queryParams: { returnUrl } });
  }
}
