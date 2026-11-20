import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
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
import { Payout } from '@domain/models/settlement.model';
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
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { ListPageController } from '@shared/utils/list-page';
import { CurrencyLookupService } from '../../../currencies/services/currency-lookup.service';
import { TenantVendorsApiService } from '../../../tenant-vendors/services/tenant-vendors-api.service';
import {
  PAYOUT_FILTER_SPEC,
  PayoutFilters,
  SETTLEMENT_PAGE_SIZE_OPTIONS,
} from '../../models/settlement-filters.model';
import { SettlementsApiService } from '../../services/settlements-api.service';
import {
  payoutColumns,
  payoutFilters,
  payoutStatusLabels,
  payoutStatusVariant,
} from '../settlement-views';

/**
 * Every bank transfer this store owes a vendor.
 *
 * Beyond the usual filters, two are **operational triage**: `staleProcessing`
 * finds transfers that have sat in processing for longer than N hours, and
 * `paidMissingEvidence` finds paid payouts with no transfer reference. Both are
 * the questions a finance admin asks after a bank run half-failed, and both are
 * reachable because the controller forwards the whole query.
 *
 * Payouts are never created here — approving a settlement creates one.
 */
@Component({
  selector: 'app-payout-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    HasPermissionDirective,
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
  templateUrl: './payout-list.component.html',
  styleUrl: './payout-list.component.scss',
})
export class PayoutListComponent implements OnInit {
  private readonly api = inject(SettlementsApiService);
  private readonly vendors = inject(TenantVendorsApiService);
  private readonly currencies = inject(CurrencyLookupService);
  private readonly currencyLookup = inject(CurrencyLookup);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly pageSizeOptions = SETTLEMENT_PAGE_SIZE_OPTIONS;

  private list!: ListPageController<Payout, PayoutFilters>;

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

  private readonly currencyCode = (id: number): string =>
    this.currencyLookup.codeFor(id) ?? `#${id}`;

  private readonly vendorSource: EntitySelectSource = this.vendors.pickerSource;

  private readonly currencySource: EntitySelectSource = (query) =>
    this.currencies.activeCurrencies({ search: query.search, per_page: query.per_page });

  readonly columns = translatedComputed(() =>
    payoutColumns(this.i18n, this.locale, this.currencyCode),
  );
  readonly statusLabels = translatedComputed(() => payoutStatusLabels(this.i18n));
  readonly statusVariant = payoutStatusVariant;

  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() => [
    ...payoutFilters(this.i18n),
    {
      kind: 'entity',
      key: 'vendorId',
      label: this.i18n.instant('settlements.filters.vendor'),
      source: this.vendorSource,
      placeholder: this.i18n.instant('filters.selectPlaceholder'),
    },
    {
      kind: 'entity',
      key: 'currencyId',
      label: this.i18n.instant('settlements.filters.currency'),
      source: this.currencySource,
      placeholder: this.i18n.instant('filters.selectPlaceholder'),
    },
  ]);

  ngOnInit(): void {
    this.list = new ListPageController<Payout, PayoutFilters>(
      {
        filters: PAYOUT_FILTER_SPEC,
        fetch: (query) => this.api.listPayouts(query),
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

  detailLink(row: Payout): (string | number)[] {
    return ['/payouts', row.id];
  }

  currencyText(id: number): string {
    return this.currencyCode(id);
  }
}
