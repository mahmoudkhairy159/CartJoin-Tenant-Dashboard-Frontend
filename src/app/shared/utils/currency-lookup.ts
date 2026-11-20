import { Injectable, inject } from '@angular/core';

import { ReferenceDataCache } from '@core/api/reference-data-cache.service';
import { CurrencyLookupService } from '@features/currencies/services/currency-lookup.service';

@Injectable({ providedIn: 'root' })
export class CurrencyLookup {
  private readonly currencies = inject(CurrencyLookupService);
  private readonly codes = inject(ReferenceDataCache).snapshot(() => this.currencies.codes());

  codeFor(id: number | null | undefined): string | undefined {
    if (typeof id !== 'number') return undefined;
    return this.codes()?.get(id)?.trim() || undefined;
  }
}
