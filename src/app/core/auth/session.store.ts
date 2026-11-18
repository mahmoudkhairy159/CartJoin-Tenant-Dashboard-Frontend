import { Injectable, computed, signal } from '@angular/core';

import { SessionCredential, TokenResponse } from './auth.models';
import { TenantAdmin } from '@domain/models/tenant-admin.model';

@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly credentialSignal = signal<SessionCredential | null>(null);
  private readonly tenantAdminSignal = signal<TenantAdmin | null>(null);
  private readonly restoringSignal = signal(false);

  readonly credential = this.credentialSignal.asReadonly();
  readonly tenantAdmin = this.tenantAdminSignal.asReadonly();
  readonly isRestoring = this.restoringSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.credentialSignal() !== null);

  setCredential(credential: SessionCredential | null): void {
    this.credentialSignal.set(credential);
  }

  setCredentialFromToken(payload: TokenResponse): SessionCredential {
    const issuedAt = Date.now();
    // Tolerate a backend that has not been updated to advertise the refresh
    // window: fall back to the access expiry so the session is never treated as
    // renewable for longer than it demonstrably is.
    const refreshMinutes = payload.refresh_expires_in_minutes ?? payload.expires_in_minutes;

    const credential: SessionCredential = {
      sessionId: this.credential()?.sessionId ?? crypto.randomUUID(),
      token: payload.token,
      expiresAt: issuedAt + payload.expires_in_minutes * 60_000,
      refreshableUntil: issuedAt + Math.max(payload.expires_in_minutes, refreshMinutes) * 60_000,
    };
    this.setCredential(credential);
    return credential;
  }

  setTenantAdmin(tenantAdmin: TenantAdmin | null): void {
    this.tenantAdminSignal.set(tenantAdmin);
  }

  setRestoring(restoring: boolean): void {
    this.restoringSignal.set(restoring);
  }

  clear(): void {
    this.credentialSignal.set(null);
    this.tenantAdminSignal.set(null);
    this.restoringSignal.set(false);
  }
}
