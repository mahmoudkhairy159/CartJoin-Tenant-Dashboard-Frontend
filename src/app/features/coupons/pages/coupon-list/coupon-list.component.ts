import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import { DateRangeComponent } from '@shared/components/date-range/date-range.component';
import { PlanActionStatusComponent, TenantFeatureAccessStore } from '@core/authorization/tenant-feature-access.store';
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
import { CouponListItem, hasRedemptions } from '@domain/models/coupon.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { ExportButtonComponent } from '@shared/components/export-button/export-button.component';
import { SyncExportButtonApi } from '@shared/components/export-button/export-button.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { syncExportButtonApi } from '@shared/utils/crud-adapters';
import { ListPageController } from '@shared/utils/list-page';
import { ListQuerySort } from '@shared/utils/list-query';
import {
  COUPON_FILTER_SPEC,
  COUPON_SORTABLE_COLUMNS,
  CouponFilters,
} from '../../models/coupon-filters.model';
import { CouponsApiService } from '../../services/coupons-api.service';
import { COUPON_PERMISSIONS } from '../../coupons.permissions';
import {
  couponColumns,
  couponFilters,
  couponSort,
  couponStatusLabels,
  couponTypeLabels,
  couponTypeVariant,
  usageLabel,
  windowLabel,
} from '../coupon-views';

/**
 * Discount codes.
 *
 * The delete prompt changes shape when the row reports redemptions, because
 * the server refuses that delete with a 422 — better to say so before the
 * click than to explain it afterwards. `redemptions_count` rides on the index
 * only, so this hint is available exactly where it is needed.
 *
 * Export streams synchronously and is **throttled to 10 a minute**; the shared
 * export control already renders a cooldown for that.
 */
@Component({
  selector: 'app-coupon-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PlanActionStatusComponent,
    RowActionComponent,
    DateRangeComponent,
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
    ExportButtonComponent,
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './coupon-list.component.html',
  styleUrl: './coupon-list.component.scss',
})
export class CouponListComponent implements OnInit {
  readonly access = inject(TenantFeatureAccessStore);
  private readonly api = inject(CouponsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = COUPON_PERMISSIONS;

  private list!: ListPageController<CouponListItem, CouponFilters>;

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

  readonly sortableColumns = COUPON_SORTABLE_COLUMNS;

  readonly columns = translatedComputed(() => couponColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => couponFilters(this.i18n));
  readonly sortDefinition = translatedComputed(() => couponSort(this.i18n));
  readonly typeLabels = translatedComputed(() => couponTypeLabels(this.i18n));
  readonly statusLabels = translatedComputed(() => couponStatusLabels(this.i18n));
  readonly typeVariant = couponTypeVariant;

  readonly exportApi: SyncExportButtonApi = syncExportButtonApi(this.api, () => this.list.query());

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, this.permissionsMap.create) && !this.access.reason('tenant.coupons.create')
      ? this.i18n.instant('coupons.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<CouponListItem, CouponFilters>(
      {
        filters: COUPON_FILTER_SPEC,
        fetch: (query) => this.api.listRecords(query),
      },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
    );
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applySort(sort: ListQuerySort | null): void {
    this.list.applySort(sort);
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
    if (this.access.reason('tenant.coupons.create')) return;
    void this.router.navigate(['/coupons/new']);
  }

  detailLink(row: CouponListItem): (string | number)[] {
    return ['/coupons', row.id];
  }

  editLink(row: CouponListItem): (string | number)[] {
    return ['/coupons', row.id, 'edit'];
  }

  usageText(row: CouponListItem): string {
    return usageLabel(this.i18n, row);
  }

  windowText(row: CouponListItem): string {
    return windowLabel(this.i18n, this.locale, row);
  }

  /**
   * A redeemed coupon cannot be deleted — the controller answers 422 to protect
   * the financial history. The prompt says which case this is; the server is
   * still the authority, so the action is offered either way.
   */
  confirmDelete(row: CouponListItem): void {
    this.confirm.run(
      {
        title: 'coupons.delete.title',
        body: hasRedemptions(row) ? 'coupons.delete.promptRedeemed' : 'coupons.delete.prompt',
        bodyParams: { code: row.code },
        confirmLabel: 'coupons.actions.delete',
        destructive: true,
      },
      () => this.api.destroy(row.id),
      {
        success: 'coupons.delete.success',
        onSuccess: () => this.list.reload(),
        onError: (error) => {
          if (error.statusCode === 404) {
            this.toast.info('coupons.delete.notFound');
            this.list.reload();
            return true;
          }
          return false;
        },
      },
    );
  }
}
