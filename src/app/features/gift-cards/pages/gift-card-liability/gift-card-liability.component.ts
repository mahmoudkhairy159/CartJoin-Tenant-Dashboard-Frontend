import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { GiftCardLiabilityRow } from '@domain/models/gift-card.model';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { PageStatus } from '@shared/utils/page-status';
import { GiftCardsApiService } from '../../services/gift-cards-api.service';
import { agingColumns, liabilityColumns } from '../gift-card-views';

/**
 * What the store still owes in gift-card credit, per currency.
 *
 * **Every figure is a decimal string computed server-side**, `available`
 * included — it is `outstanding - reserved` via `bcsub`. Recomputing it here
 * would mean floating-point arithmetic on money, which hard rule 5 forbids, so
 * the numbers are printed exactly as they arrived.
 *
 * The aging buckets are a second table over the same rows rather than ten
 * columns in one, because a row with fourteen money columns is unreadable on
 * anything narrower than a desktop.
 */
@Component({
  selector: 'app-gift-card-liability',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './gift-card-liability.component.html',
  styleUrl: './gift-card-liability.component.scss',
})
export class GiftCardLiabilityComponent {
  private readonly api = inject(GiftCardsApiService);
  private readonly currencyLookup = inject(CurrencyLookup);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly rows = signal<readonly GiftCardLiabilityRow[]>([]);

  private readonly currencyCode = (id: number): string =>
    this.currencyLookup.nameFor(id) ?? `${this.i18n.instant('relationships.currency')} #${id}`;

  readonly columns = translatedComputed(() => liabilityColumns(this.i18n, this.currencyCode));
  readonly agingColumnDefs = translatedComputed(() => agingColumns(this.i18n, this.currencyCode));

  constructor() {
    this.load();
  }

  retry(): void {
    this.load();
  }

  private load(): void {
    this.status.set('loading');

    this.api
      .liability()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => {
          this.rows.set(rows);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }
}
