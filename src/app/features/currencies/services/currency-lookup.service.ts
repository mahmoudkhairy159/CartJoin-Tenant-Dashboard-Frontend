import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable, expand, reduce } from 'rxjs';

import { ReferenceDataCache } from '@core/api/reference-data-cache.service';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { CurrencyDropdownQuery } from '../models/currency-filters.model';
import { CurrenciesApiService } from './currencies-api.service';

@Injectable({ providedIn: 'root' })
export class CurrencyLookupService {
  private readonly api = inject(CurrenciesApiService);
  private readonly cache = inject(ReferenceDataCache);

  currencies(query: CurrencyDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    if (query.search) {
      return this.api.dropdown(query);
    }

    return this.cache.read('currencies', { ...query, view: 'dropdown' }, () =>
      this.api.dropdown(query),
    );
  }

  activeCurrencies(
    query: Omit<CurrencyDropdownQuery, 'isActive'> = {},
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.currencies({ ...query, isActive: 1 });
  }

  invalidate(): void {
    this.cache.invalidate('currencies');
  }

  /**
   * Cached id → ISO-code map of the active currencies (e.g. for inline money
   * suffixes). The shared lookup cache deduplicates overlapping reads.
   */
  codes(): Observable<ReadonlyMap<number, string>> {
    return this.cache.read('currencies', { view: 'codes' }, () => this.api.listRecords({ isActive: 1, per_page: 100 }).pipe(
      expand((page) =>
        page && page.pagination.current_page < page.pagination.last_page
          ? this.api.listRecords({
              isActive: 1,
              per_page: 100,
              page: page.pagination.current_page + 1,
            })
          : EMPTY,
      ),
      reduce((codes, page) => {
        for (const item of page?.items ?? []) {
          codes.set(item.id, item.code);
        }
        return codes;
      }, new Map<number, string>()),
    ));
  }
}
