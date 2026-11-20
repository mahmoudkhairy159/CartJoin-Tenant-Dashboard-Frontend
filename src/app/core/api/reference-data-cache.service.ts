import { Injectable, inject } from '@angular/core';
import {
  ReferenceCache,
  createReferenceSnapshot,
  type ReferenceCacheDomain,
  type ReferenceCacheParams,
} from '@cartjoin/dashboard-core/reference-cache';
import { defer, type Observable } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';

@Injectable({ providedIn: 'root' })
export class ReferenceDataCache {
  private readonly cache = inject(ReferenceCache);
  private readonly session = inject(SessionStore);
  private readonly i18n = inject(I18nService);
  private readonly legacySessions = new WeakMap<object, number>();
  private legacySequence = 0;

  scope(): string | null {
    const credential = this.session.credential();
    if (!credential) return null;

    const sessionId = credential.sessionId ?? this.legacySessionId(credential);
    return `tenant:${sessionId}:${this.session.tenantAdmin()?.tenant_id ?? 'pending'}`;
  }

  identity(): string | null {
    const scope = this.scope();
    return scope === null ? null : `${scope}:${this.i18n.language()}`;
  }

  read<T>(
    domain: ReferenceCacheDomain,
    params: ReferenceCacheParams,
    load: () => Observable<T>,
    locale?: string,
  ): Observable<T> {
    return defer(() => this.cache.read(
      { domain, scope: this.scope(), locale: locale ?? this.i18n.language(), params },
      load,
    ));
  }

  snapshot<T>(load: () => Observable<T | undefined>): () => T | undefined {
    return createReferenceSnapshot(() => this.identity(), load);
  }

  invalidate(domain: ReferenceCacheDomain, params?: ReferenceCacheParams): void {
    this.cache.invalidate(domain, { params });
  }

  private legacySessionId(credential: object): string {
    let id = this.legacySessions.get(credential);
    if (id === undefined) {
      id = ++this.legacySequence;
      this.legacySessions.set(credential, id);
    }
    return `legacy-${id}`;
  }
}
