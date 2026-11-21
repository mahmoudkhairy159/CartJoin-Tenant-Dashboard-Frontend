import { MediaCellComponent } from '@shared/components/media-cell/media-cell.component';
import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import { PlanActionStatusComponent, TenantFeatureAccessStore, planErrorKey } from '@core/authorization/tenant-feature-access.store';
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
import {
  FlashSale,
  canActivateFlashSale,
  canCancelFlashSale,
  canEndFlashSale,
} from '@domain/models/flash-sale.model';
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
import {
  FLASH_SALE_FILTER_SPEC,
  FLASH_SALE_SORTABLE_COLUMNS,
  FlashSaleFilters,
} from '../../models/flash-sale-filters.model';
import { FlashSalesApiService } from '../../services/flash-sales-api.service';
import { FLASH_SALE_PERMISSIONS } from '../../flash-sales.permissions';
import {
  flashSaleColumns,
  flashSaleFilters,
  flashSaleStatusLabels,
  flashSaleStatusVariant,
} from '../flash-sale-views';

/**
 * Time-boxed sales.
 *
 * Each lifecycle verb is offered only from the state that accepts it, and each
 * is gated by **its own permission key** — a role may be able to end a running
 * sale without being able to start one.
 */
@Component({
  selector: 'app-flash-sale-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MediaCellComponent,
    PlanActionStatusComponent,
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
  templateUrl: './flash-sale-list.component.html',
  styleUrl: './flash-sale-list.component.scss',
})
export class FlashSaleListComponent implements OnInit {
  readonly access = inject(TenantFeatureAccessStore);
  private readonly api = inject(FlashSalesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = FLASH_SALE_PERMISSIONS;
  readonly canActivate = canActivateFlashSale;
  readonly canEnd = canEndFlashSale;
  readonly canCancel = canCancelFlashSale;

  private list!: ListPageController<FlashSale, FlashSaleFilters>;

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

  readonly sortableColumns = FLASH_SALE_SORTABLE_COLUMNS;

  readonly columns = translatedComputed(() => flashSaleColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => flashSaleFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => flashSaleStatusLabels(this.i18n));
  readonly statusVariant = flashSaleStatusVariant;

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, this.permissionsMap.create) && !this.access.reason('tenant.flash-sales.create')
      ? this.i18n.instant('flashSales.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<FlashSale, FlashSaleFilters>(
      {
        filters: FLASH_SALE_FILTER_SPEC,
        fetch: (query) => this.api.listRecords(query),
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
    if (this.access.reason('tenant.flash-sales.create')) return;
    void this.router.navigate(['/flash-sales/new']);
  }

  detailLink(row: FlashSale): (string | number)[] {
    return ['/flash-sales', row.id];
  }

  editLink(row: FlashSale): (string | number)[] {
    return ['/flash-sales', row.id, 'edit'];
  }

  confirmActivate(row: FlashSale): void {
    if (this.access.reason('tenant.flash-sales.create')) return;
    this.runLifecycle(row, 'activate', () => this.api.activate(row.id));
  }

  confirmEnd(row: FlashSale): void {
    this.runLifecycle(row, 'end', () => this.api.end(row.id));
  }

  confirmCancel(row: FlashSale): void {
    this.runLifecycle(row, 'cancel', () => this.api.cancel(row.id));
  }

  confirmDelete(row: FlashSale): void {
    this.confirm.run(
      {
        title: 'flashSales.delete.title',
        body: 'flashSales.delete.prompt',
        bodyParams: { name: row.name ?? `#${row.id}` },
        confirmLabel: 'flashSales.actions.delete',
        destructive: true,
      },
      () => this.api.destroy(row.id),
      {
        success: 'flashSales.delete.success',
        onSuccess: () => this.list.reload(),
        onError: (error) => {
          if (error.statusCode === 404) {
            this.toast.info('flashSales.delete.notFound');
            this.list.reload();
            return true;
          }
          return false;
        },
      },
    );
  }

  /**
   * The three lifecycle routes share one shape: confirm, call, re-read.
   *
   * ⚠️ An invalid transition comes back as **404**, not 422: the service throws
   * a plain `Exception` and the controller routes every exception through its
   * not-found handler. So a refused transition is reported as "no longer
   * available" rather than as a missing sale, and the list is re-read so the
   * real state shows.
   */
  private runLifecycle(
    row: FlashSale,
    action: 'activate' | 'end' | 'cancel',
    call: () => ReturnType<FlashSalesApiService['activate']>,
  ): void {
    this.confirm.run(
      {
        title: `flashSales.${action}.title`,
        body: `flashSales.${action}.prompt`,
        bodyParams: { name: row.name ?? `#${row.id}` },
        confirmLabel: `flashSales.actions.${action}`,
        destructive: action === 'cancel',
      },
      call,
      {
        success: `flashSales.${action}.success`,
        onSuccess: () => this.list.reload(),
        onError: (error) => {
          const reason = planErrorKey(error);
          if (reason) {
            this.access.refresh();
            this.toast.error(reason);
            return true;
          }
          if (error.statusCode === 404) {
            this.toast.info('flashSales.lifecycle.unavailable');
            this.list.reload();
            return true;
          }
          return false;
        },
      },
    );
  }
}
