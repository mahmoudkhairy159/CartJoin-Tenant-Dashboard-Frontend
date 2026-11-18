import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  defer,
  shareReplay,
  throwError,
  Observable,
  catchError,
  finalize,
  map,
  of,
  switchMap,
  tap,
} from 'rxjs';

import { AuthApiService } from '@features/auth/services/auth-api.service';
import { SessionPermissionsHydrator } from '@core/authorization/session-permissions.hydrator';
import { TenantAdmin } from '@domain/models/tenant-admin.model';
import { LoginRequest, SessionCredential } from './auth.models';
import { RefreshScheduler } from './refresh.scheduler';
import { SessionStore } from './session.store';
import { TokenStorage } from './token.storage';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private refreshInFlight: Observable<SessionCredential> | null = null;
  private readonly api = inject(AuthApiService);
  private readonly session = inject(SessionStore);
  private readonly storage = inject(TokenStorage);
  private readonly scheduler = inject(RefreshScheduler);
  private readonly permissionsHydrator = inject(SessionPermissionsHydrator);
  private readonly router = inject(Router);

  /**
   * Signs in, then completes the session identity.
   *
   * The login body alone is not enough to run the app. `Tenant\AuthService::login`
   * returns the model without eager-loading anything, and `TenantAdminResource`
   * wraps `role` in `whenLoaded()`, so the response carries **no role at all** —
   * no `permission_type`, no permission list. Gating against that would deny
   * every check and render an empty shell.
   *
   * So the flow is: store the credential, then `/auth/get-info` (which does load
   * the role), then hydrate the role's permission list. Only the first step is
   * required for the session to be valid; the identity call is not optional
   * though, because without a role there is nothing to authorize against.
   */
  login(payload: LoginRequest): Observable<TenantAdmin> {
    return this.api.login(payload).pipe(
      map((response) => {
        if (!response) {
          throw new Error('Login response did not include session data.');
        }

        this.session.setCredential(null);
        const credential = this.session.setCredentialFromToken(response);
        this.storage.write(credential);
        this.session.setTenantAdmin(response.tenant_admin);
        this.schedule(credential);
        return response.tenant_admin;
      }),
      switchMap((tenantAdmin) =>
        this.getInfo().pipe(
          catchError(() => of(tenantAdmin)),
          switchMap(() => this.hydratePermissions(tenantAdmin)),
        ),
      ),
    );
  }

  /**
   * Fills in the role's permission list, best effort.
   *
   * Resolves to the freshest identity in the store either way: a failure here
   * leaves gating permissive rather than breaking the sign-in.
   */
  private hydratePermissions(fallback: TenantAdmin): Observable<TenantAdmin> {
    return this.permissionsHydrator
      .hydrate()
      .pipe(map(() => this.session.tenantAdmin() ?? fallback));
  }

  logout(): Observable<void | undefined> {
    return this.api.logout().pipe(
      catchError(() => of(undefined)),
      finalize(() => this.clearSession()),
    );
  }

  refreshToken(): Observable<SessionCredential> {
    this.refreshInFlight ??= defer(() => {
      const initial = this.session.credential();
      return this.storage.withRefreshLock(() => {
        const latest = this.storage.read();
        if (!initial || !latest) return throwError(() => new Error('Session ended.'));
        if (latest.token !== initial.token) {
          if (!initial.sessionId || latest.sessionId !== initial.sessionId) {
            return throwError(() => new Error('Session changed in another tab.'));
          }
          // Another tab already rotated this same sign-in. Never refresh its
          // blacklisted predecessor or replay a request into a different login.
          this.session.setCredential(latest);
          this.schedule(latest);
          return of(latest);
        }
        return this.api.refreshToken().pipe(
          map((response) => {
            if (!response) throw new Error('Refresh response did not include a credential.');
            // Logout/account-switch while a response was in flight wins.
            if (this.storage.read()?.token !== initial.token) {
              throw new Error('Session changed during renewal.');
            }
            const credential = this.session.setCredentialFromToken(response);
            this.storage.write(credential);
            this.schedule(credential);
            return credential;
          }),
        );
      });
    }).pipe(
      finalize(() => {
        this.refreshInFlight = null;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.refreshInFlight;
  }

  getInfo(): Observable<TenantAdmin> {
    return this.api.getInfo().pipe(
      map((tenantAdmin) => {
        if (!tenantAdmin) {
          throw new Error('Current tenant administrator response was empty.');
        }

        this.session.setTenantAdmin(tenantAdmin);
        return tenantAdmin;
      }),
    );
  }

  restore(): Observable<TenantAdmin | null> {
    const credential = this.storage.read();
    if (!credential) {
      return of(null);
    }

    this.session.setRestoring(true);
    this.session.setCredential(credential);
    this.schedule(credential);

    return this.getInfo().pipe(
      tap((tenantAdmin) => this.session.setTenantAdmin(tenantAdmin)),
      // `/auth/get-info` loads the role but not its permission list; resolve it
      // before any guard runs against the restored session.
      switchMap((tenantAdmin) => this.hydratePermissions(tenantAdmin)),
      catchError(() => {
        this.clearSession();
        return of(null);
      }),
      finalize(() => this.session.setRestoring(false)),
    );
  }

  clearSession(): void {
    this.scheduler.cancel();
    this.storage.clear(this.session.credential());
    this.session.clear();
  }

  closeSessionAndRedirect(): void {
    this.clearSession();
    void this.router.navigate(['/auth/login']);
  }

  private schedule(credential: SessionCredential): void {
    this.scheduler.schedule(credential.expiresAt, () => this.refreshToken());
  }
}
