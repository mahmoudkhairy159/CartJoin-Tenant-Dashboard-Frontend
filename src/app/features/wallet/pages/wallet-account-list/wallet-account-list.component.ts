import { MoneyPipe } from '@shared/pipes/money.pipe';
import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  inject,
} from '@angular/core';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { WalletAccount } from '@domain/models/wallet.model';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { CurrencyLookupService } from '../../../currencies/services/currency-lookup.service';
import {
  WALLET_ACCOUNT_FILTER_SPEC,
  WALLET_PAGE_SIZE_OPTIONS,
  WalletAccountFilters,
} from '../../models/wallet-filters.model';
import { WalletApiService } from '../../services/wallet-api.service';
import {
  accountColumns,
  accountFilters,
  accountStatusLabels,
  accountStatusVariant,
  chipValue,
} from '../wallet-views';

/**
 * Every customer store-credit account this tenant holds.
 *
 * **Three filters and no sorting.** `listAccounts` reads `search` (over the
 * customer's name and email), `status` and `currency_id`, and orders by
 * `last_activity_at` — so no column here is sortable.
 *
 * Balances are decimal strings and are printed exactly as they arrived;
 * `available_balance` is computed server-side as posted minus held, so it is
 * never re-derived here.
 */
@Component({
  selector: 'app-wallet-account-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe,
    RowActionComponent,
    MoneyPipe,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatMenuModule,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './wallet-account-list.component.html',
  styleUrl: './wallet-account-list.component.scss',
})
export class WalletAccountListComponent implements OnInit {
  private readonly api = inject(WalletApiService);
  private readonly currencies = inject(CurrencyLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  private list!: ListPageController<WalletAccount, WalletAccountFilters>;

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage(): Signal<string> {
    return this.list.errorMessage;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }

  private readonly currencySource: EntitySelectSource = (query) =>
    this.currencies.activeCurrencies({ search: query.search, per_page: query.per_page });

  readonly pageSizeOptions = WALLET_PAGE_SIZE_OPTIONS;

  readonly columns = translatedComputed(() => accountColumns(this.i18n, this.locale));
  readonly statusLabels = translatedComputed(() => accountStatusLabels(this.i18n));
  readonly statusVariant = accountStatusVariant;
  readonly chip = chipValue;

  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() => [
    ...accountFilters(this.i18n),
    {
      // A store can hold balances in any enabled currency, so the picker is
      // remote rather than a static option list.
      kind: 'entity',
      key: 'currency_id',
      label: this.i18n.instant('wallet.accounts.filters.currency'),
      source: this.currencySource,
      placeholder: this.i18n.instant('filters.selectPlaceholder'),
    },
  ]);

  ngOnInit(): void {
    this.list = new ListPageController<WalletAccount, WalletAccountFilters>(
      {
        filters: WALLET_ACCOUNT_FILTER_SPEC,
        fetch: (query) => this.api.listAccounts(query),
      },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
    );
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  detailLink(row: WalletAccount): (string | number)[] {
    return ['/wallet/accounts', row.public_id];
  }
}
