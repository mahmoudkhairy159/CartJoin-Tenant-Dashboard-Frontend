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
import { InventoryMovement } from '@domain/models/inventory.model';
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
  INVENTORY_MOVEMENT_FILTER_SPEC,
  InventoryMovementFilters,
} from '../../models/inventory-filters.model';
import { InventoryApiService } from '../../services/inventory-api.service';
import { LocationLookupService } from '../../services/location-lookup.service';
import {
  inventoryMovementColumns,
  inventoryMovementFilters,
  inventoryMovementVariant,
  referenceLabel,
} from '../inventory-list-views';

/**
 * Every reason a number changed.
 *
 * Index only — no show, no write. Movements are a consequence of adjustments,
 * orders and returns, so there is nothing to create here and no row to open.
 *
 * The backend orders these newest-first and reads no sort parameter, so the
 * table is deliberately not sortable rather than offering headers that do
 * nothing.
 */
@Component({
  selector: 'app-inventory-movement-list',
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
  templateUrl: './inventory-movement-list.component.html',
  styleUrl: './inventory-movement-list.component.scss',
})
export class InventoryMovementListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  private readonly api = inject(InventoryApiService);
  private readonly lookup = inject(LocationLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  private list!: ListPageController<InventoryMovement, InventoryMovementFilters>;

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
    inventoryMovementColumns(this.i18n, this.locale, (id) =>
      typeof id === 'number' ? (this.lookup.labelMap().get(id) ?? null) : null,
    ),
  );

  readonly filterDefinitions = translatedComputed(() =>
    inventoryMovementFilters(this.i18n, (query) =>
      this.api.locationOptionsSource({ search: query.search, per_page: query.per_page }),
    ),
  );

  readonly dash = translatedComputed(() => this.i18n.instant('inventory.emptyValue'));
  readonly movementVariant = inventoryMovementVariant;

  ngOnInit(): void {
    this.lookup.ensureLoaded();

    this.list = new ListPageController<InventoryMovement, InventoryMovementFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: INVENTORY_MOVEMENT_FILTER_SPEC,
        fetch: (query) => this.api.listMovements(query),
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

  reference(movement: InventoryMovement): string {
    return referenceLabel(movement, this.dash());
  }
}
