import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  Signal,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { VendorAddress } from '@domain/models/tenant-vendor.model';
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
  VENDOR_ADDRESS_FILTER_SPEC,
  VendorAddressFilters,
} from '../../models/tenant-vendor-filters.model';
import { TenantVendorsApiService } from '../../services/tenant-vendors-api.service';
import {
  addressLabel,
  vendorAddressColumns,
  vendorAddressFilters,
  vendorAddressTypeLabels,
} from '../tenant-vendor-views';

/**
 * Where the store's vendors ship from and return to.
 *
 * Read-only, and gated on `tenant-vendors.show` rather than a key of its own —
 * seeing a vendor means seeing its addresses.
 */
@Component({
  selector: 'app-vendor-address-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './vendor-address-list.component.html',
  styleUrl: './vendor-address-list.component.scss',
})
export class VendorAddressListComponent implements OnInit {
  /** Lets a vendor page embed this list scoped to that vendor. */
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  private readonly api = inject(TenantVendorsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);

  private list!: ListPageController<VendorAddress, VendorAddressFilters>;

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

  readonly columns = translatedComputed(() => vendorAddressColumns(this.i18n));
  readonly typeLabels = translatedComputed(() => vendorAddressTypeLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('tenantVendors.emptyValue'));

  readonly filterDefinitions = translatedComputed(() =>
    vendorAddressFilters(this.i18n, (query) =>
      this.api.vendorOptionsSource({ search: query.search, per_page: query.per_page }),
    ),
  );

  ngOnInit(): void {
    this.list = new ListPageController<VendorAddress, VendorAddressFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: VENDOR_ADDRESS_FILTER_SPEC,
        fetch: (query) => this.api.listAddresses(query),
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

  address(row: VendorAddress): string {
    return addressLabel(row, this.dash());
  }
}
