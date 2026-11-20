import { HttpContext } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Subscription, finalize, take } from 'rxjs';

import { ReferenceDataCache } from '@core/api/reference-data-cache.service';
import { SKIP_FORBIDDEN_TOAST } from '@core/interceptors/error.interceptor';
import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { InventoryApiService, locationLabel } from './inventory-api.service';

const LOOKUP_PAGE_SIZE = 100;

/** Provides location labels to inventory rows that carry only the location ID. */
@Injectable({ providedIn: 'root' })
export class LocationLookupService {
  private readonly api = inject(InventoryApiService);
  private readonly cache = inject(ReferenceDataCache);
  private readonly emptyLabels = new Map<number, string>();
  private readonly labels = signal<{ identity: string; values: ReadonlyMap<number, string> } | null>(null);
  private request?: Subscription;
  private pendingIdentity?: string;

  readonly labelMap = computed(() => {
    const current = this.labels();
    return current?.identity === this.cache.identity() ? current.values : this.emptyLabels;
  });

  invalidate(): void {
    this.request?.unsubscribe();
    this.cache.invalidate('inventory-locations');
    this.labels.set(null);
  }

  ensureLoaded(): void {
    const identity = this.cache.identity();
    if (identity === null || identity === this.pendingIdentity) return;

    this.request?.unsubscribe();
    this.pendingIdentity = identity;
    this.request = this.cache.read('inventory-locations', { per_page: LOOKUP_PAGE_SIZE }, () =>
      this.api.listLocations(
        { per_page: LOOKUP_PAGE_SIZE },
        {
          // A balance reader may lack the permission to load locations.
          context: new HttpContext().set(SKIP_FORBIDDEN_TOAST, true).set(SKIP_GLOBAL_LOADING, true),
        },
      ),
    ).pipe(take(1), finalize(() => { this.pendingIdentity = undefined; })).subscribe({
      next: (page) => {
        if (this.cache.identity() === identity && page) {
          const values = new Map(page.items.map((item) => [item.id, locationLabel(item)]));
          this.labels.set({ identity, values });
        }
      },
      error: () => undefined,
    });
  }

  labelFor(id: number | null | undefined): string | null {
    return typeof id === 'number' ? (this.labelMap().get(id) ?? null) : null;
  }
}
