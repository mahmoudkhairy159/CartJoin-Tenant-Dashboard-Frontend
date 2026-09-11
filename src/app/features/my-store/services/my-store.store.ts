import { Injectable, computed, signal } from '@angular/core';

import { Tenant, TenantSuspensionState } from '@domain/models/tenant.model';

/**
 * The acting store, held for the whole session.
 *
 * Unlike an entity list — which is never cached, because it goes stale the
 * moment anyone edits a row — there is exactly one store per session and it
 * changes only when this operator changes it. Every write in
 * {@link MyStoreApiService} returns the updated record and pushes it here, so
 * the cache cannot drift from a save made in this tab.
 *
 * It exists because the shell needs the store's name and suspension state on
 * every screen: the header shows the name (the session payload does not carry
 * it — `/auth/get-info` loads only `role`), and a suspended store needs a
 * persistent banner rather than a surprise 403 on the first write.
 */
@Injectable({ providedIn: 'root' })
export class MyStoreStore {
  private readonly tenantSignal = signal<Tenant | null>(null);
  private readonly suspensionSignal = signal<TenantSuspensionState | null>(null);

  readonly tenant = this.tenantSignal.asReadonly();
  readonly suspension = this.suspensionSignal.asReadonly();

  /** The store name for the header, or null before the first load. */
  readonly name = computed(() => this.tenantSignal()?.name?.trim() || null);

  /**
   * Whether to show the suspension banner.
   *
   * Deliberately false while unknown: a banner that flashes on every cold start
   * before the check returns would train the operator to ignore it.
   */
  readonly isSuspended = computed(() => this.suspensionSignal()?.status === 'suspended');

  set(tenant: Tenant | null): void {
    this.tenantSignal.set(tenant);
  }

  setSuspension(state: TenantSuspensionState | null): void {
    this.suspensionSignal.set(state);
  }

  clear(): void {
    this.tenantSignal.set(null);
    this.suspensionSignal.set(null);
  }
}
