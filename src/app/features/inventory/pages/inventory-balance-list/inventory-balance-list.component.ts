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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { translatedComputed } from '@core/i18n/translated-computed';
import { InventoryBalance } from '@domain/models/inventory.model';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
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
  INVENTORY_BALANCE_FILTER_SPEC,
  InventoryBalanceFilters,
} from '../../models/inventory-filters.model';
import { InventoryApiService } from '../../services/inventory-api.service';
import { INVENTORY_PERMISSIONS } from '../../inventory.permissions';
import { LocationLookupService } from '../../services/location-lookup.service';
import {
  inventoryBalanceColumns,
  inventoryBalanceFilters,
  inventoryBalanceStatusLabels,
  inventoryBalanceStatusVariant,
} from '../inventory-list-views';
import { StockTransferDialogComponent } from './stock-transfer-dialog.component';

/**
 * How much of everything the store has, and where.
 *
 * Balance rows are read-only. Stock corrections and transfers are separate
 * operations that record their own movements.
 *
 * `available` is `on_hand - reserved`, computed server-side. It is displayed as
 * received and never recomputed here, so a reservation the client has not seen
 * cannot make the two disagree.
 */
@Component({
  selector: 'app-inventory-balance-list',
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
    HasPermissionDirective,
    ActionButtonComponent,
  ],
  templateUrl: './inventory-balance-list.component.html',
  styleUrl: './inventory-balance-list.component.scss',
})
export class InventoryBalanceListComponent implements OnInit {
  /** Lets a product or variant page embed this list scoped to itself. */
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  private readonly api = inject(InventoryApiService);
  private readonly lookup = inject(LocationLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly dialog = inject(MatDialog);
  private readonly session = inject(SessionStore);
  private readonly permissions = inject(PermissionService);
  readonly transferPermission = INVENTORY_PERMISSIONS.transfers.create;

  private list!: ListPageController<InventoryBalance, InventoryBalanceFilters>;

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

  /** Reading the lookup signal here is what repaints the table once it lands. */
  readonly columns = translatedComputed(() => {
    const columns = inventoryBalanceColumns(this.i18n, this.locale, (id) =>
      typeof id === 'number' ? (this.lookup.labelMap().get(id) ?? null) : null,
    );
    const admin = this.session.tenantAdmin();
    return !admin?.branch_access_restricted && this.permissions.has(admin?.role, this.transferPermission)
      ? [...columns, { key: 'transfer', header: this.i18n.instant('inventory.transfer.title') }]
      : columns;
  });

  readonly filterDefinitions = translatedComputed(() =>
    inventoryBalanceFilters(this.i18n, (query) =>
      this.api.locationOptionsSource({ search: query.search, per_page: query.per_page }),
    ),
  );

  readonly statusLabels = translatedComputed(() => inventoryBalanceStatusLabels(this.i18n));
  readonly statusVariant = inventoryBalanceStatusVariant;

  ngOnInit(): void {
    this.lookup.ensureLoaded();

    this.list = new ListPageController<InventoryBalance, InventoryBalanceFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: INVENTORY_BALANCE_FILTER_SPEC,
        fetch: (query) => this.api.listBalances(query),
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

  /** The only way to change a number on this screen. */
  adjustStock(): void {
    void this.router.navigate(['/inventory/adjustments/new']);
  }

  transferStock(balance: InventoryBalance): void {
    this.dialog.open<StockTransferDialogComponent, InventoryBalance, boolean>(StockTransferDialogComponent,
      {
        data: balance,
        panelClass: 'app-dialog-panel',
        width: '32rem',
        maxWidth: 'calc(100vw - 2 * var(--appSpace3))',
      },
    ).afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((updated) => {
      if (updated) this.list.reload();
    });
  }
}
