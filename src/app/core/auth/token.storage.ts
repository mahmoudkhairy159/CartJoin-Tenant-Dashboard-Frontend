import { Injectable } from '@angular/core';
import { Observable, defer, firstValueFrom, from } from 'rxjs';

import { SessionCredential } from './auth.models';

const TOKEN_STORAGE_KEY = 'tenant.auth.credential';

@Injectable({ providedIn: 'root' })
export class TokenStorage {
  read(): SessionCredential | null {
    const raw = this.storage?.getItem(TOKEN_STORAGE_KEY);
    if (!raw) {
      return null;
    }

    try {
      const parsed = JSON.parse(raw) as Partial<SessionCredential>;
      if (typeof parsed.token === 'string' && typeof parsed.expiresAt === 'number') {
        return {
          token: parsed.token,
          ...(typeof parsed.sessionId === 'string' ? { sessionId: parsed.sessionId } : {}),
          expiresAt: parsed.expiresAt,
          // Credentials persisted before the refresh window existed only carry
          // an access expiry; treat those as non-renewable rather than guessing.
          refreshableUntil:
            typeof parsed.refreshableUntil === 'number'
              ? parsed.refreshableUntil
              : parsed.expiresAt,
        };
      }
    } catch {
      this.clear();
    }

    return null;
  }

  write(credential: SessionCredential): void {
    this.storage?.setItem(TOKEN_STORAGE_KEY, JSON.stringify(credential));
  }

  clear(expected?: SessionCredential | null): void {
    // A stale tab must not sign out a newer login in another tab.
    if (expected !== undefined) {
      const current = this.read();
      if (
        !expected ||
        !current ||
        (current.token !== expected.token &&
          (!expected.sessionId || current.sessionId !== expected.sessionId))
      )
        return;
    }
    this.storage?.removeItem(TOKEN_STORAGE_KEY);
  }

  withRefreshLock<T>(work: () => Observable<T>): Observable<T> {
    return defer(() => {
      // Web Locks serialize rotation across tabs on this application origin.
      // Unsupported browsers retain the service's within-tab single flight.
      if (typeof navigator !== 'undefined' && navigator.locks) {
        return from(
          navigator.locks.request(TOKEN_STORAGE_KEY + '.refresh', () => firstValueFrom(work())),
        );
      }
      return work();
    });
  }

  private get storage(): Storage | null {
    return typeof localStorage === 'undefined' ? null : localStorage;
  }
}
