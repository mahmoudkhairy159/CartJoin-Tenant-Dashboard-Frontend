import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  computed,
  inject,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ToastService } from '@core/notifications/toast.service';
import { InventoryLocation } from '@domain/models/inventory.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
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
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { INVENTORY_PERMISSIONS } from '../../inventory.permissions';
import {
  INVENTORY_LOCATION_FILTER_SPEC,
  INVENTORY_LOCATION_SORTABLE_COLUMNS,
  InventoryLocationFilters,
} from '../../models/inventory-filters.model';
import { InventoryApiService } from '../../services/inventory-api.service';
import { LocationLookupService } from '../../services/location-lookup.service';
import {
  inventoryLocationColumns,
  inventoryLocationFilters,
  inventoryLocationStatusLabels,
} from '../inventory-list-views';

/**
 * Where the store keeps stock.
 *
 * The only writable resource in the inventory module, and the one the other
 * three screens depend on: every balance, adjustment and movement names a
 * location, so the labels here are what make those screens readable.
 *
 * Deleting is offered but deliberately blunt about what it means — the backend
 * has no reassignment step, so balances filed at a deleted location are
 * orphaned rather than moved.
 */
@Component({
  selector: 'app-inventory-location-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatDividerModule,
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
  templateUrl: './inventory-location-list.component.html',
  styleUrl: './inventory-location-list.component.scss',
})
export class InventoryLocationListComponent implements OnInit {
  private readonly api = inject(InventoryApiService);
  private readonly lookup = inject(LocationLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = INVENTORY_PERMISSIONS.locations;

  private list!: ListPageController<InventoryLocation, InventoryLocationFilters>;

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
  get isFiltered() {
    return this.list.isFiltered;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }
  get sortState() {
    return this.list.sortState;
  }

  readonly sortableColumns = INVENTORY_LOCATION_SORTABLE_COLUMNS;

  readonly columns = translatedComputed(() => inventoryLocationColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => inventoryLocationFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => inventoryLocationStatusLabels(this.i18n));

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, this.permissionsMap.create)
      ? this.i18n.instant('inventory.locations.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<InventoryLocation, InventoryLocationFilters>(
      {
        filters: INVENTORY_LOCATION_FILTER_SPEC,
        fetch: (query) => this.api.listLocations(query),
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

  applySort(sort: DataTableSort | null): void {
    this.list.applySort(sort);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  create(): void {
    void this.router.navigate(['/inventory/locations/new']);
  }

  editLink(row: InventoryLocation): (string | number)[] {
    return ['/inventory/locations', row.id, 'edit'];
  }

  /**
   * Nothing moves the stock filed at a location before it goes, so the prompt
   * says that outright instead of asking a bare "are you sure".
   */
  confirmDelete(row: InventoryLocation): void {
    this.confirm.run(
      {
        title: 'inventory.locations.delete.title',
        body: 'inventory.locations.delete.prompt',
        bodyParams: { name: row.code },
        confirmLabel: 'inventory.locations.actions.delete',
        destructive: true,
      },
      () => this.api.destroyLocation(row.id),
      {
        success: 'inventory.locations.delete.success',
        onSuccess: () => {
          this.lookup.invalidate();
          this.list.reload();
        },
        onError: (error) => {
          if (error.statusCode === 404) {
            this.toast.info('inventory.locations.delete.notFound');
            this.list.reload();
            return true;
          }
          return false;
        },
      },
    );
  }
}
