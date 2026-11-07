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

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { OrderItemCommission } from '@domain/models/commission.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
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
  COMMISSION_FILTER_SPEC,
  COMMISSION_PAGE_SIZE_OPTIONS,
  CommissionFilters,
} from '../../models/commission-filters.model';
import { CommissionsApiService } from '../../services/commissions-api.service';
import { COMMISSION_PERMISSIONS } from '../../commissions.permissions';
import {
  commissionColumns,
  commissionFilters,
  commissionStatusLabels,
  commissionStatusVariant,
} from '../commission-views';

/**
 * Every commission this store has captured, one row per order item.
 *
 * **Nothing is sortable**: the controller applies `orderByDesc('created_at')`
 * and reads no `sortBy`, so newest-first is the only order the API offers.
 *
 * The vendor and currency pickers are remote, and the two range filters go out
 * as indexed query arrays because that is what `eloquent-filter` decodes.
 */
@Component({
  selector: 'app-commission-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MoneyPipe,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatMenuModule,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './commission-list.component.html',
  styleUrl: './commission-list.component.scss',
})
export class CommissionListComponent implements OnInit {
  private readonly api = inject(CommissionsApiService);
  private readonly vendors = inject(TenantVendorsApiService);
  private readonly currencies = inject(CurrencyLookupService);
  private readonly currencyLookup = inject(CurrencyLookup);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissions = COMMISSION_PERMISSIONS;
  readonly pageSizeOptions = COMMISSION_PAGE_SIZE_OPTIONS;

  private list!: ListPageController<OrderItemCommission, CommissionFilters>;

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

  /** Rows carry only `currency_id`, so the code comes from the session lookup. */
  private readonly currencyCode = (id: number): string =>
    this.currencyLookup.nameFor(id) ?? `${this.i18n.instant('relationships.currency')} #${id}`;

  private readonly vendorSource: EntitySelectSource = (query) =>
    this.vendors.vendorOptionsSource({ search: query.search, per_page: query.per_page });

  private readonly currencySource: EntitySelectSource = (query) =>
    this.currencies.activeCurrencies({ search: query.search, per_page: query.per_page });

  readonly columns = translatedComputed(() =>
    commissionColumns(this.i18n, this.locale, this.currencyCode),
  );
  readonly statusLabels = translatedComputed(() => commissionStatusLabels(this.i18n));
  readonly statusVariant = commissionStatusVariant;

  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() => [
    ...commissionFilters(this.i18n),
    {
      kind: 'entity',
      key: 'vendorId',
      label: this.i18n.instant('commissions.filters.vendor'),
      source: this.vendorSource,
      placeholder: this.i18n.instant('filters.selectPlaceholder'),
    },
    {
      kind: 'entity',
      key: 'currencyId',
      label: this.i18n.instant('commissions.filters.currency'),
      source: this.currencySource,
      placeholder: this.i18n.instant('filters.selectPlaceholder'),
    },
  ]);

  ngOnInit(): void {
    this.list = new ListPageController<OrderItemCommission, CommissionFilters>(
      {
        filters: COMMISSION_FILTER_SPEC,
        fetch: (query) => this.api.listCommissions(query),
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

  detailLink(row: OrderItemCommission): (string | number)[] {
    return ['/commissions', row.id];
  }

  currencyText(id: number): string {
    return this.currencyCode(id);
  }

  openTools(): void {
    void this.router.navigate(['/commissions/tools']);
  }
}
