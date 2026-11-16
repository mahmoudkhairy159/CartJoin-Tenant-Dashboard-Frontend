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
import { Promotion, canActivatePromotion } from '@domain/models/promotion.model';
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
  PROMOTION_FILTER_SPEC,
  PROMOTION_SORTABLE_COLUMNS,
  PromotionFilters,
} from '../../models/promotion-filters.model';
import { PromotionsApiService } from '../../services/promotions-api.service';
import { PROMOTION_PERMISSIONS } from '../../promotions.permissions';
import {
  promotionColumns,
  promotionFilters,
  promotionStatusLabels,
  promotionStatusVariant,
} from '../promotion-views';

/**
 * Automatic discounts: rules that decide when, rewards that decide what.
 *
 * **Activate is offered only for a draft**, because that is the only state the
 * service accepts — but the confirmation still explains that activation can be
 * refused, since the overlap check runs server-side against promotions this
 * screen may not be showing.
 */
@Component({
  selector: 'app-promotion-list',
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
  templateUrl: './promotion-list.component.html',
  styleUrl: './promotion-list.component.scss',
})
export class PromotionListComponent implements OnInit {
  private readonly api = inject(PromotionsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = PROMOTION_PERMISSIONS;
  readonly canActivate = canActivatePromotion;

  private list!: ListPageController<Promotion, PromotionFilters>;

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

  readonly sortableColumns = PROMOTION_SORTABLE_COLUMNS;

  readonly columns = translatedComputed(() => promotionColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => promotionFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => promotionStatusLabels(this.i18n));
  readonly statusVariant = promotionStatusVariant;

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, this.permissionsMap.create)
      ? this.i18n.instant('promotions.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<Promotion, PromotionFilters>(
      {
        filters: PROMOTION_FILTER_SPEC,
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
    void this.router.navigate(['/promotions/new']);
  }

  detailLink(row: Promotion): (string | number)[] {
    return ['/promotions', row.id];
  }

  editLink(row: Promotion): (string | number)[] {
    return ['/promotions', row.id, 'edit'];
  }

  /**
   * Activation runs an overlap check against active, non-stackable promotions
   * at the same priority. A conflict is a 422 with the offending promotion's
   * name in the message, which the toast surfaces as the server wrote it.
   */
  confirmActivate(row: Promotion): void {
    this.confirm.run(
      {
        title: 'promotions.activate.title',
        body: 'promotions.activate.prompt',
        bodyParams: { name: row.name },
        confirmLabel: 'promotions.actions.activate',
        destructive: false,
      },
      () => this.api.activate(row.id),
      {
        success: 'promotions.activate.success',
        onSuccess: () => this.list.reload(),
        onError: (error) => {
          if (error.statusCode === 404) {
            this.toast.info('promotions.delete.notFound');
            this.list.reload();
            return true;
          }
          return false;
        },
      },
    );
  }

  confirmDelete(row: Promotion): void {
    this.confirm.run(
      {
        title: 'promotions.delete.title',
        body: 'promotions.delete.prompt',
        bodyParams: { name: row.name },
        confirmLabel: 'promotions.actions.delete',
        destructive: true,
      },
      () => this.api.destroy(row.id),
      {
        success: 'promotions.delete.success',
        onSuccess: () => this.list.reload(),
        onError: (error) => {
          if (error.statusCode === 404) {
            this.toast.info('promotions.delete.notFound');
            this.list.reload();
            return true;
          }
          return false;
        },
      },
    );
  }
}
