import { HttpContext } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { catchError, of, tap } from 'rxjs';

import { SKIP_FORBIDDEN_TOAST } from '@core/interceptors/error.interceptor';
import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { InventoryApiService, locationLabel } from './inventory-api.service';

/** A store has a handful of locations, not thousands. One page covers it. */
const LOOKUP_PAGE_SIZE = 100;

/**
 * Turns a `location_id` into something an operator recognises.
 *
 * Balances, adjustments and movements all carry a bare `location_id` and embed
 * no location object, so three screens would otherwise show `#3`. This loads
 * the location list once per session and hands out codes.
 *
 * It is **best-effort on purpose**. A role with
 * `inventory.balances.show` but not `inventory.locations.show` can read
 * balances and gets a 403 here; that must not produce a toast or blank the
 * screen, so the failure is swallowed and ids render as ids. Same reasoning as
 * the session permission hydrator.
 */
@Injectable({ providedIn: 'root' })
export class LocationLookupService {
  private readonly api = inject(InventoryApiService);

  private readonly labels = signal<ReadonlyMap<number, string>>(new Map());
  private loading = false;
  private loaded = false;

  /** Re-read after a location is created, renamed or deleted. */
  invalidate(): void {
    this.loaded = false;
    this.labels.set(new Map());
  }

  /** Safe to call from every list's `ngOnInit`; only the first call fetches. */
  ensureLoaded(): void {
    if (this.loaded || this.loading) {
      return;
    }
    this.loading = true;

    this.api
      .listLocations(
        { per_page: LOOKUP_PAGE_SIZE },
        // Silent: a 403 here is an ordinary outcome, and the spinner belongs
        // to the list the operator actually asked for.
        {
          context: new HttpContext().set(SKIP_FORBIDDEN_TOAST, true).set(SKIP_GLOBAL_LOADING, true),
        },
      )
      .pipe(
        tap((page) => {
          const next = new Map<number, string>();
          for (const location of page?.items ?? []) {
            next.set(location.id, locationLabel(location));
          }
          this.labels.set(next);
          this.loaded = true;
          this.loading = false;
        }),
        catchError(() => {
          // No permission, or the call failed. Ids stay ids.
          this.loading = false;
          return of(undefined);
        }),
      )
      .subscribe();
  }

  /** The signal the columns read, so a late load repaints the table. */
  readonly labelMap = this.labels.asReadonly();

  labelFor(id: number | null | undefined): string | null {
    return typeof id === 'number' ? (this.labels().get(id) ?? null) : null;
  }
}
