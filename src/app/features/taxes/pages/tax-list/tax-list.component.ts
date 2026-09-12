import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  Signal,
  computed,
  inject,
  input,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { TaxListItem } from '@domain/models/tax.model';
import { GeoLookupService } from '@features/geo/services/geo-lookup.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableComponent,
  DataTableSort,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterBarSort,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import {
  TaxFilters,
  TaxListQuery,
  TAX_FILTER_SPEC,
  TAX_SORTABLE_COLUMNS,
} from '../../models/tax-filters.model';
import { TaxesApiService } from '../../services/taxes-api.service';
import { createTaxActions } from '../../tax-actions';
import { TAX_PERMISSIONS } from '../../taxes.permissions';
import { taxColumns, taxFilters, taxSortDefinition, taxStatusLabels } from '../tax-list-view';

@Component({
  selector: 'app-tax-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
    ActionButtonComponent,
    HasPermissionDirective,
    DataTableComponent,
    DataTableCellDirective,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './tax-list.component.html',
  styleUrl: './tax-list.component.scss',
})
export class TaxListComponent implements OnInit {
  private readonly api = inject(TaxesApiService);
  private readonly geoLookup = inject(GeoLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);

  readonly scopedCountryId = input<number | null>(null);
  readonly scopedTenantId = input<number | null>(null);
  readonly isScoped = computed(
    () => this.scopedCountryId() !== null || this.scopedTenantId() !== null,
  );
  readonly permissionsMap = TAX_PERMISSIONS;

  private readonly actions = createTaxActions({
    destroy: (id) => this.api.destroy(id),
    toggleActive: (id) => this.api.toggleActive(id),
  });

  private list!: ListPageController<TaxListItem, TaxFilters>;

  /**
   * Built here, not in a field initializer: `ListPageController` fetches on its
   * first `queryParamMap` emission, which is synchronous. A field initializer
   * would run that fetch during construction — before `scopedTenantId` /
   * `scopedCountryId` are bound — and the embedded tabs would load the whole
   * cross-tenant list. `GeoListComponent` and `TenantBranchListComponent` defer
   * for the same reason.
   */
  ngOnInit(): void {
    this.list = new ListPageController<TaxListItem, TaxFilters>(
      {
        fetch: (query) => this.api.listRecords(this.scopedListQuery(query)),
        filters: TAX_FILTER_SPEC,
      },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
    );
  }

  get query() {
    return this.list.query;
  }
  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }
  get sortState() {
    return this.list.sortState;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }

  readonly isFiltered = computed(() => {
    if (!this.isScoped()) {
      return this.list.isFiltered();
    }
    const current = this.query();
    return (
      Boolean(current.search) ||
      (this.scopedCountryId() === null && current.countryId !== undefined) ||
      current.isActive !== undefined
    );
  });

  readonly togglingId = this.actions.togglingId;
  readonly statusLabels = translatedComputed(() => taxStatusLabels(this.i18n));
  readonly sortDefinition = translatedComputed(() => taxSortDefinition(this.i18n));
  readonly columns = translatedComputed(() =>
    taxColumns(this.i18n, { includeCountry: this.scopedCountryId() === null }),
  );
  readonly filterDefinitions = translatedComputed(() =>
    taxFilters(this.i18n, (query) => this.geoLookup.countries(query), {
      includeCountry: this.scopedCountryId() === null,
    }),
  );
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, TAX_PERMISSIONS.create)
      ? this.i18n.instant('taxes.actions.create')
      : null,
  );

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  applySort(sort: DataTableSort | FilterBarSort | null): void {
    this.list.applySort(sort);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  create(): void {
    void this.router.navigate(['/taxes/new'], {
      queryParams: {
        countryId: this.scopedCountryId(),
      },
    });
  }

  detailLink(row: TaxListItem): (string | number)[] {
    return ['/taxes', row.id];
  }

  editLink(row: TaxListItem): (string | number)[] {
    return ['/taxes', row.id, 'edit'];
  }

  confirmDelete(row: TaxListItem): void {
    this.actions.confirmDelete(row, { onSuccess: () => this.list.reload() });
  }

  toggleActive(row: TaxListItem): void {
    this.actions.toggleActive(row, { onSuccess: () => this.list.reload() });
  }

  private scopedListQuery(query: TaxListQuery): TaxListQuery {
    return {
      ...query,
      ...(this.scopedTenantId() !== null ? { tenantId: this.scopedTenantId() ?? undefined } : {}),
      ...(this.scopedCountryId() !== null
        ? { countryId: this.scopedCountryId() ?? undefined }
        : {}),
    };
  }

  readonly sortableColumns = TAX_SORTABLE_COLUMNS;
}
