import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { LoyaltyAccount } from '@domain/models/loyalty.model';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  ExportButtonApi,
  ExportButtonComponent,
} from '@shared/components/export-button/export-button.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterDefinition,
  FilterOption,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import {
  LOYALTY_ACCOUNT_FILTER_SPEC,
  LOYALTY_PAGE_SIZE_OPTIONS,
  LoyaltyAccountFilters,
} from '../../models/loyalty-filters.model';
import { LOYALTY_PERMISSIONS } from '../../loyalty.permissions';
import { LoyaltyApiService } from '../../services/loyalty-api.service';
import {
  accountColumns,
  accountFilters,
  accountStatusLabels,
  accountStatusVariant,
} from '../loyalty-views';

/**
 * Every customer's points account.
 *
 * **Two filters and no search.** `listAccounts` reads exactly `status` and
 * `tier_id`, and nothing in the module reads `search` or any sort — so the
 * toolbar offers no search box and no sortable column.
 *
 * The tier filter compares the **numeric** `tier_id` column, and the tier list
 * rows are raw models that carry their numeric `id`, so the options are built
 * from the tier list rather than from a dropdown endpoint (there is none).
 * A failure to load them leaves the status filter working on its own rather
 * than blocking the page.
 *
 * **Export** is the module's `POST /loyalty/exports` with `report_type: 2`,
 * driven by the shared button through the adapters on `LoyaltyApiService`.
 * The backend job ignores the filters it is sent, so the hint beside the
 * button says the file holds every account.
 */
@Component({
  selector: 'app-loyalty-account-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatMenuModule,
    HasPermissionDirective,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    ExportButtonComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './loyalty-account-list.component.html',
  styleUrl: './loyalty-account-list.component.scss',
})
export class LoyaltyAccountListComponent implements OnInit {
  private readonly api = inject(LoyaltyApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  private list!: ListPageController<LoyaltyAccount, LoyaltyAccountFilters>;

  /** Tier options for the filter; empty until (or unless) the tiers load. */
  private readonly tierOptions = signal<readonly FilterOption[]>([]);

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

  readonly exportPermission = LOYALTY_PERMISSIONS.export;
  readonly pageSizeOptions = LOYALTY_PAGE_SIZE_OPTIONS;

  /** Filters are read at click time so the request records the current view. */
  readonly exportApi: ExportButtonApi = {
    start: () => this.api.startAccountsExport(this.list.query()),
    status: (publicId) => this.api.exportStatus(publicId),
    download: (publicId) => this.api.downloadExport(publicId),
  };

  readonly columns = translatedComputed(() => accountColumns(this.i18n, this.locale));
  readonly statusLabels = translatedComputed(() => accountStatusLabels(this.i18n));
  readonly statusVariant = accountStatusVariant;

  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() => {
    const definitions = [...accountFilters(this.i18n)];
    const tiers = this.tierOptions();

    if (tiers.length > 0) {
      definitions.push({
        key: 'tier_id',
        label: this.i18n.instant('loyalty.accounts.filters.tier'),
        options: tiers,
      });
    }

    return definitions;
  });

  ngOnInit(): void {
    this.list = new ListPageController<LoyaltyAccount, LoyaltyAccountFilters>(
      {
        filters: LOYALTY_ACCOUNT_FILTER_SPEC,
        fetch: (query) => this.api.listAccounts(query),
      },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
    );

    this.loadTierOptions();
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

  detailLink(row: LoyaltyAccount): (string | number)[] {
    return ['/loyalty/accounts', row.public_id];
  }

  /**
   * Tiers are few, so one page of a hundred is the whole set. An error is
   * swallowed on purpose: the tier filter simply does not appear, and the rest
   * of the screen keeps working.
   */
  private loadTierOptions(): void {
    this.api
      .listTiers({ per_page: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.tierOptions.set(
            (page?.items ?? []).map((tier) => ({
              label: tier.code,
              value: tier.id,
            })),
          );
        },
        error: () => this.tierOptions.set([]),
      });
  }
}
