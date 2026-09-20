import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { VendorPayoutAccount } from '@domain/models/tenant-vendor.model';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import {
  TENANT_VENDOR_PAGE_SIZE_OPTIONS,
  VENDOR_PAYOUT_ACCOUNT_FILTER_SPEC,
  VendorPayoutAccountFilters,
} from '../../models/tenant-vendor-filters.model';
import { TenantVendorsApiService } from '../../services/tenant-vendors-api.service';
import {
  verifiedLabels,
  vendorPayoutAccountColumns,
  vendorPayoutAccountFilters,
} from '../tenant-vendor-views';

/**
 * Where the store's vendors get paid.
 *
 * ⚠️ **Every account reference is masked before it leaves the server**, and no
 * endpoint on this guard returns the full value. The screen says so once,
 * plainly, rather than letting an operator assume the masked string is
 * something they could copy into a bank transfer.
 *
 * Read-only, behind its own key — unlike addresses, which ride on the vendor's.
 */
@Component({
  selector: 'app-vendor-payout-account-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    AlertComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './vendor-payout-account-list.component.html',
  styleUrl: './vendor-payout-account-list.component.scss',
})
export class VendorPayoutAccountListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  private readonly api = inject(TenantVendorsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  private list!: ListPageController<VendorPayoutAccount, VendorPayoutAccountFilters>;

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }

  readonly columns = translatedComputed(() => vendorPayoutAccountColumns(this.i18n, this.locale));
  readonly verifiedMap = translatedComputed(() => verifiedLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('tenantVendors.emptyValue'));
  readonly pageSizeOptions = TENANT_VENDOR_PAGE_SIZE_OPTIONS;

  readonly filterDefinitions = translatedComputed(() =>
    vendorPayoutAccountFilters(this.i18n, (query) =>
      this.api.vendorOptionsSource({ search: query.search, per_page: query.per_page }),
    ),
  );

  ngOnInit(): void {
    this.list = new ListPageController<VendorPayoutAccount, VendorPayoutAccountFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: VENDOR_PAYOUT_ACCOUNT_FILTER_SPEC,
        fetch: (query) => this.api.listPayoutAccounts(query),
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

  /** `is_verified` arrives as a boolean or a tinyint depending on the driver. */
  isVerified(row: VendorPayoutAccount): boolean {
    return row.is_verified === true || row.is_verified === 1;
  }
}
