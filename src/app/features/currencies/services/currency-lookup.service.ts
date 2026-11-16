import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable, expand, reduce, shareReplay } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { CurrencyDropdownQuery } from '../models/currency-filters.model';
import { CurrenciesApiService } from './currencies-api.service';

@Injectable({ providedIn: 'root' })
export class CurrencyLookupService {
  private readonly api = inject(CurrenciesApiService);
  private readonly i18n = inject(I18nService);

  private readonly cache = new Map<string, Observable<Paginated<DropdownOption> | undefined>>();

  currencies(query: CurrencyDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    if (query.search) {
      return this.api.dropdown(query);
    }

    const key = `${this.i18n.language()}:${query.isActive ?? 'all'}:${query.per_page ?? 'default'}`;
    const cached = this.cache.get(key);
    if (cached) {
      return cached;
    }

    const feed = this.api.dropdown(query).pipe(shareReplay({ bufferSize: 1, refCount: false }));
    this.cache.set(key, feed);
    return feed;
  }

  activeCurrencies(
    query: Omit<CurrencyDropdownQuery, 'isActive'> = {},
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.currencies({ ...query, isActive: 1 });
  }

  invalidate(): void {
    this.cache.clear();
    this.codeMap = null;
  }

  private codeMap: Observable<ReadonlyMap<number, string>> | null = null;

  /**
   * Cached id → ISO-code map of the active currencies (e.g. for inline money
   * suffixes). Cold observable; shareReplay'd so every consumer shares one
   * request per locale/invalidations.
   */
  codes(): Observable<ReadonlyMap<number, string>> {
    this.codeMap ??= this.api.listRecords({ isActive: 1, per_page: 100 }).pipe(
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
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.codeMap;
  }
}
