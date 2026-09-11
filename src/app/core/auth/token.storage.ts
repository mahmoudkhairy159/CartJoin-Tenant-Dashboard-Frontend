import { Injectable } from '@angular/core';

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

  clear(): void {
    this.storage?.removeItem(TOKEN_STORAGE_KEY);
  }

  private get storage(): Storage | null {
    return typeof localStorage === 'undefined' ? null : localStorage;
  }
}
