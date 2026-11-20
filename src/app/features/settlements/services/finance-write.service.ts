import { Injectable, inject } from '@angular/core';
import { Observable, defer, switchMap, tap } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { ApiError } from '@core/models/api-error.model';
import { PreferenceStorage } from '@core/preferences/preference.storage';
import { newIdempotencyKey } from '@shared/utils/idempotency';

/** Keeps a finance command's key through navigation and ambiguous responses. */
@Injectable({ providedIn: 'root' })
export class FinanceWriteService {
  private readonly session = inject(SessionStore);
  private readonly storage = inject(PreferenceStorage);

  run<T>(
    action: string,
    payload: unknown,
    revision: string | null,
    send: (key: string) => Observable<T>,
  ): Observable<T> {
    return defer(() => this.reserve(action, payload, revision)).pipe(
      switchMap(({ slot, key }) => send(key).pipe(tap(() => this.forgetCompleted(slot, key)))),
    );
  }

  private async reserve(action: string, payload: unknown, revision: string | null) {
    const actor = this.session.tenantAdmin();
    if (!actor) {
      throw { statusCode: 401, message: 'settlements.financeWriteUnavailable' } satisfies ApiError;
    }

    try {
      // Only the digest and key reach browser storage. Bank proof, destination
      // and private notes remain in the request and the current form.
      const input = new TextEncoder().encode(
        JSON.stringify([actor.tenant_id, actor.id, action, revision, payload]),
      );
      const digest = await crypto.subtle.digest('SHA-256', input);
      const fingerprint = Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join('');
      const slot = `finance-write.${fingerprint}`;

      // An account change during the asynchronous digest must not submit a
      // command under a different tenant or actor.
      const reserveSlot = () => {
        const current = this.session.tenantAdmin();
        if (current?.id !== actor.id || current.tenant_id !== actor.tenant_id) {
          throw new Error('Finance session changed.');
        }

        const existing = this.storage.read<string | null>(slot, null);
        if (existing) return { slot, key: existing };

        const key = newIdempotencyKey();
        this.storage.write(slot, key);
        if (this.storage.read<string | null>(slot, null) !== key) {
          throw new Error('Finance retry key could not be persisted.');
        }
        return { slot, key };
      };

      return await navigator.locks.request(slot, reserveSlot);
    } catch {
      throw { statusCode: 409, message: 'settlements.financeWriteUnavailable' } satisfies ApiError;
    }
  }

  private forgetCompleted(slot: string, key: string): void {
    void navigator.locks
      .request(slot, () => {
        if (this.storage.read<string | null>(slot, null) === key) this.storage.remove(slot);
      })
      .catch(() => {
        // If cleanup fails, a later identical action safely replays.
      });
  }
}
