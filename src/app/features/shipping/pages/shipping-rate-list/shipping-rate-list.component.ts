import { MoneyPipe } from '@shared/pipes/money.pipe';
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
import { ShippingRate } from '@domain/models/shipping.model';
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
  SHIPPING_RATE_FILTER_SPEC,
  ShippingRateFilters,
} from '../../models/shipping-filters.model';
import { ShippingApiService } from '../../services/shipping-api.service';
import { SHIPPING_RATE_PERMISSIONS } from '../../shipping.permissions';
import { freeLabels, rateColumns, rateFilters } from '../shipping-views';

/**
 * What a method charges, and between which order and weight bounds.
 *
 * Also the Rates tab on a method's detail page. There is no detail route: a
 * rate's `show` returns exactly the six fields the row already shows, so a
 * second request would buy nothing.
 */
@Component({
  selector: 'app-shipping-rate-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe,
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
  templateUrl: './shipping-rate-list.component.html',
  styleUrl: './shipping-rate-list.component.scss',
})
export class ShippingRateListComponent implements OnInit {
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

  readonly permissionsMap = SHIPPING_RATE_PERMISSIONS;

  /** The method this list is pinned to, when embedded on a method page. */
  readonly scopedMethodId = this.relatedScope?.['shippingMethodId'] ?? null;

  private readonly methodSource: EntitySelectSource = (query) =>
    this.api.methodOptions({ search: query.search });

  private list!: ListPageController<ShippingRate, ShippingRateFilters>;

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

  readonly columns = translatedComputed(() => rateColumns(this.i18n));
  readonly freeChipLabels = translatedComputed(() => freeLabels(this.i18n));

  /** The method control disappears where the method is fixed. */
  readonly filterDefinitions = translatedComputed(() =>
    rateFilters(this.i18n, this.methodSource).filter(
      (filter) => this.scopedMethodId === null || filter.key !== 'shippingMethodId',
    ),
  );

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, this.permissionsMap.create)
      ? this.i18n.instant('shippingRates.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<ShippingRate, ShippingRateFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: SHIPPING_RATE_FILTER_SPEC,
        fetch: (query) => this.api.listRates(query),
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
    void this.router.navigate(
      ['/shipping-rates/new'],
      this.scopedMethodId === null
        ? {}
        : { queryParams: { shippingMethodId: this.scopedMethodId } },
    );
  }

  editLink(row: ShippingRate): (string | number)[] {
    return ['/shipping-rates', row.id, 'edit'];
  }

  confirmDelete(row: ShippingRate): void {
    this.confirm.run(
      {
        title: 'shippingRates.delete.title',
        body: 'shippingRates.delete.prompt',
        bodyParams: { rate: row.rate },
        confirmLabel: 'shippingRates.actions.delete',
        destructive: true,
      },
      () => this.api.destroyRate(row.id),
      {
        success: 'shippingRates.delete.success',
        onSuccess: () => this.list.reload(),
        onError: (error) => {
          if (error.statusCode === 404) {
            this.toast.info('shippingRates.delete.notFound');
            this.list.reload();
            return true;
          }
          return false;
        },
      },
    );
  }
}
