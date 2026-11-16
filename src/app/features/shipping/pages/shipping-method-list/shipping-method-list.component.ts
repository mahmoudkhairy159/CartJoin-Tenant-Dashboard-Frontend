import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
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
import { ShippingMethod } from '@domain/models/shipping.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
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
  SHIPPING_METHOD_FILTER_SPEC,
  ShippingMethodFilters,
} from '../../models/shipping-filters.model';
import { ShippingApiService } from '../../services/shipping-api.service';
import { SHIPPING_METHOD_PERMISSIONS } from '../../shipping.permissions';
import {
  methodColumns,
  methodFilters,
  methodTypeLabels,
  methodTypeVariant,
} from '../shipping-views';

/**
 * How a store ships within a zone.
 *
 * Also the Methods tab on a zone's detail page: when `RELATED_LIST_SCOPE`
 * supplies `shippingZoneId` the list is pinned to that zone, its zone filter is
 * hidden, and the create button carries the zone through — because a method can
 * only be created under one.
 *
 * Standalone, the create button has to ask for a zone first, so it opens the
 * form with no zone pre-chosen and the form's own picker takes over.
 */
@Component({
  selector: 'app-shipping-method-list',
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
  templateUrl: './shipping-method-list.component.html',
  styleUrl: './shipping-method-list.component.scss',
})
export class ShippingMethodListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  private readonly api = inject(ShippingApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = SHIPPING_METHOD_PERMISSIONS;

  /** The zone this list is pinned to, when it is embedded on a zone page. */
  readonly scopedZoneId = this.relatedScope?.['shippingZoneId'] ?? null;

  private readonly zoneSource: EntitySelectSource = (query) =>
    this.api.zoneOptions({ search: query.search });

  private list!: ListPageController<ShippingMethod, ShippingMethodFilters>;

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

  readonly columns = translatedComputed(() => methodColumns(this.i18n));
  readonly typeLabels = translatedComputed(() => methodTypeLabels(this.i18n));
  readonly statusLabels = translatedComputed(() => ({
    true: this.i18n.instant('status.active'),
    false: this.i18n.instant('status.inactive'),
  }));

  /** The zone control disappears where the zone is fixed — it could only lie. */
  readonly filterDefinitions = translatedComputed(() =>
    methodFilters(this.i18n, this.zoneSource).filter(
      (filter) => this.scopedZoneId === null || filter.key !== 'shippingZoneId',
    ),
  );

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, this.permissionsMap.create)
      ? this.i18n.instant('shippingMethods.actions.create')
      : null,
  );

  readonly typeVariant = methodTypeVariant;

  ngOnInit(): void {
    this.list = new ListPageController<ShippingMethod, ShippingMethodFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: SHIPPING_METHOD_FILTER_SPEC,
        fetch: (query) => this.api.listMethods(query),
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

  /** Carries the pinned zone into the form; standalone, the form asks for one. */
  create(): void {
    void this.router.navigate(
      ['/shipping-methods/new'],
      this.scopedZoneId === null ? {} : { queryParams: { shippingZoneId: this.scopedZoneId } },
    );
  }

  detailLink(row: ShippingMethod): (string | number)[] {
    return ['/shipping-methods', row.id];
  }

  editLink(row: ShippingMethod): (string | number)[] {
    return ['/shipping-methods', row.id, 'edit'];
  }

  /** Cascades to the method's rates, so the prompt says so. */
  confirmDelete(row: ShippingMethod): void {
    this.confirm.run(
      {
        title: 'shippingMethods.delete.title',
        body: 'shippingMethods.delete.prompt',
        bodyParams: { name: row.name },
        confirmLabel: 'shippingMethods.actions.delete',
        destructive: true,
      },
      () => this.api.destroyMethod(row.id),
      {
        success: 'shippingMethods.delete.success',
        onSuccess: () => this.list.reload(),
        onError: (error) => {
          if (error.statusCode === 404) {
            this.toast.info('shippingMethods.delete.notFound');
            this.list.reload();
            return true;
          }
          return false;
        },
      },
    );
  }
}
