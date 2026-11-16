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
import { ShippingZone } from '@domain/models/shipping.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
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
import {
  SHIPPING_ZONE_FILTER_SPEC,
  ShippingZoneFilters,
} from '../../models/shipping-filters.model';
import { ShippingApiService } from '../../services/shipping-api.service';
import { SHIPPING_ZONE_PERMISSIONS } from '../../shipping.permissions';
import { zoneColumns, zoneFilters } from '../shipping-views';

/**
 * Where a store ships to.
 *
 * A zone is a named bag of countries, states and cities; shipping methods hang
 * off it, and rates off those. Deleting one therefore takes its methods and
 * rates with it, which is what the confirmation says.
 *
 * There is no `toggle-is-active` route on this resource — `apiResource` and
 * nothing more — so the active flag is changed in the form like any other
 * field, not from a row action.
 */
@Component({
  selector: 'app-shipping-zone-list',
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
  templateUrl: './shipping-zone-list.component.html',
  styleUrl: './shipping-zone-list.component.scss',
})
export class ShippingZoneListComponent implements OnInit {
  private readonly api = inject(ShippingApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = SHIPPING_ZONE_PERMISSIONS;

  private list!: ListPageController<ShippingZone, ShippingZoneFilters>;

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

  readonly columns = translatedComputed(() => zoneColumns(this.i18n));
  readonly filterDefinitions = translatedComputed(() => zoneFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => ({
    true: this.i18n.instant('status.active'),
    false: this.i18n.instant('status.inactive'),
  }));

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, this.permissionsMap.create)
      ? this.i18n.instant('shippingZones.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<ShippingZone, ShippingZoneFilters>(
      {
        filters: SHIPPING_ZONE_FILTER_SPEC,
        fetch: (query) => this.api.listZones(query),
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
    void this.router.navigate(['/shipping-zones/new']);
  }

  detailLink(row: ShippingZone): (string | number)[] {
    return ['/shipping-zones', row.id];
  }

  editLink(row: ShippingZone): (string | number)[] {
    return ['/shipping-zones', row.id, 'edit'];
  }

  /** Cascades to the zone's methods and their rates, so the prompt says so. */
  confirmDelete(row: ShippingZone): void {
    this.confirm.run(
      {
        title: 'shippingZones.delete.title',
        body: 'shippingZones.delete.prompt',
        bodyParams: { name: row.name },
        confirmLabel: 'shippingZones.actions.delete',
        destructive: true,
      },
      () => this.api.destroyZone(row.id),
      {
        success: 'shippingZones.delete.success',
        onSuccess: () => this.list.reload(),
        onError: (error) => {
          if (error.statusCode === 404) {
            this.toast.info('shippingZones.delete.notFound');
            this.list.reload();
            return true;
          }
          return false;
        },
      },
    );
  }
}
