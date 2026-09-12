import { Provider } from '@angular/core';
import { Observable, of } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { CurrencyLookupService } from '@features/currencies/services/currency-lookup.service';
import { GeoLookupService } from '@features/geo/services/geo-lookup.service';

/**
 * Reference-data lookup doubles for specs that render a picker only as part of
 * a larger screen.
 *
 * The geography cascade and the currency select resolve their options through
 * root-provided lookup services, which reach `HttpClient`. Angular root-
 * provides `HttpClient` over a fetch backend, so a spec that renders one of
 * these pickers without a double issues a **live request to the configured
 * backend** — see the guard in `setup.ts`. That is slow, order-dependent, and
 * fails outright when offline.
 *
 * These stubs return empty feeds because the specs that need them assert on
 * form state and payloads, not on picker contents. A spec that is genuinely
 * about the cascade or about the wire format should use
 * `provideHttpClientTesting` and assert on the requests instead — that is what
 * `geo-cascade.component.spec.ts` does.
 */
function emptyFeed(): Observable<Paginated<DropdownOption>> {
  return of({
    items: [],
    pagination: {
      total: 0,
      per_page: 100,
      current_page: 1,
      last_page: 1,
      from: null,
      to: null,
    },
  });
}

/** Serves empty country/state/city feeds to `app-geo-cascade`. */
export function provideGeoLookupStub(): Provider {
  return {
    provide: GeoLookupService,
    useValue: {
      countries: () => emptyFeed(),
      states: () => emptyFeed(),
      cities: () => emptyFeed(),
      // Geography is read-only on this guard, so the only invalidation left is
      // the language switch — there is no per-level or cascade-delete variant.
      invalidateAll: () => undefined,
    } satisfies Partial<GeoLookupService>,
  };
}

/** Serves an empty currency feed to `app-currency-select`. */
export function provideCurrencyLookupStub(): Provider {
  return {
    provide: CurrencyLookupService,
    useValue: {
      currencies: () => emptyFeed(),
      activeCurrencies: () => emptyFeed(),
      invalidate: () => undefined,
    } satisfies Partial<CurrencyLookupService>,
  };
}
