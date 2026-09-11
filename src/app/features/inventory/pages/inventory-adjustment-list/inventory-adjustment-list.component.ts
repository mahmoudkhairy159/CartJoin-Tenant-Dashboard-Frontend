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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { InventoryAdjustment } from '@domain/models/inventory.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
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
import { INVENTORY_PERMISSIONS } from '../../inventory.permissions';
import {
  INVENTORY_ADJUSTMENT_FILTER_SPEC,
  InventoryAdjustmentFilters,
} from '../../models/inventory-filters.model';
import { InventoryApiService } from '../../services/inventory-api.service';
import { LocationLookupService } from '../../services/location-lookup.service';
import {
  adjustmentNetChange,
  inventoryAdjustmentColumns,
  inventoryAdjustmentFilters,
  inventoryAdjustmentStatusVariant,
} from '../inventory-list-views';

/**
 * Deliberate corrections to stock.
 *
 * **There is no edit and no delete**, because the backend offers neither. An
 * adjustment records something that happened; a mistake is corrected by posting
 * the opposite adjustment, not by rewriting history. The row menu therefore has
 * one entry, and the list does not pretend otherwise.
 *
 * The net column sums the lines client-side. That is arithmetic on integers the
 * server already computed, not a re-derivation of money, so it is safe.
 */
@Component({
  selector: 'app-inventory-adjustment-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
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
  templateUrl: './inventory-adjustment-list.component.html',
  styleUrl: './inventory-adjustment-list.component.scss',
})
export class InventoryAdjustmentListComponent implements OnInit {
  private readonly api = inject(InventoryApiService);
  private readonly lookup = inject(LocationLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);

  readonly permissionsMap = INVENTORY_PERMISSIONS.adjustments;

  private list!: ListPageController<InventoryAdjustment, InventoryAdjustmentFilters>;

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

  readonly columns = translatedComputed(() =>
    inventoryAdjustmentColumns(this.i18n, this.locale, (id) =>
      typeof id === 'number' ? (this.lookup.labelMap().get(id) ?? null) : null,
    ),
  );

  readonly filterDefinitions = translatedComputed(() =>
    inventoryAdjustmentFilters(this.i18n, (query) =>
      this.api.locationOptionsSource({ search: query.search, per_page: query.per_page }),
    ),
  );

  readonly statusVariant = inventoryAdjustmentStatusVariant;
  readonly netChange = adjustmentNetChange;

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, this.permissionsMap.create)
      ? this.i18n.instant('inventory.adjustments.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.lookup.ensureLoaded();

    this.list = new ListPageController<InventoryAdjustment, InventoryAdjustmentFilters>(
      {
        filters: INVENTORY_ADJUSTMENT_FILTER_SPEC,
        fetch: (query) => this.api.listAdjustments(query),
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

  create(): void {
    void this.router.navigate(['/inventory/adjustments/new']);
  }

  detailLink(row: InventoryAdjustment): (string | number)[] {
    return ['/inventory/adjustments', row.id];
  }

  lineCount(row: InventoryAdjustment): number {
    return row.items?.length ?? 0;
  }
}
