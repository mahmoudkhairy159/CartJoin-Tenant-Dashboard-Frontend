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
import { LoyaltyTierStatus } from '@domain/enums/loyalty-tier-status';
import { LoyaltyTier } from '@domain/models/loyalty.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { LOYALTY_PAGE_SIZE_OPTIONS } from '../../models/loyalty-filters.model';
import { LoyaltyApiService } from '../../services/loyalty-api.service';
import { LOYALTY_PERMISSIONS } from '../../loyalty.permissions';
import { metricLabels, tierColumns, tierStatusLabels, tierStatusVariant } from '../loyalty-views';

/**
 * The programme's tiers, in the order customers climb them.
 *
 * **No filters and no sorting.** `LoyaltyTierService::list` accepts a filter
 * array, ignores it, and orders by `sort_order` — so there is no filter bar
 * and no sortable column here, only paging.
 *
 * **A tier is deactivated, never deleted**: there is no DELETE route, and an
 * inactive tier keeps its history. The action is therefore "deactivate", and
 * it is offered only for a tier that is currently active.
 */
@Component({
  selector: 'app-loyalty-tier-list',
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
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './loyalty-tier-list.component.html',
  styleUrl: './loyalty-tier-list.component.scss',
})
export class LoyaltyTierListComponent implements OnInit {
  private readonly api = inject(LoyaltyApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly confirm = createConfirmAction();

  readonly permissions = LOYALTY_PERMISSIONS;

  /**
   * A tier's only page is its editor (`/loyalty/tiers/:publicId`), guarded by
   * `loyalty.tiers.manage`, while this list needs only `loyalty.tiers.show` —
   * so a read-only role reads the code as text rather than following a link
   * the route guard would refuse.
   */
  readonly canEdit = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role, this.permissions.tiersManage),
  );
  readonly pageSizeOptions = LOYALTY_PAGE_SIZE_OPTIONS;

  private list!: ListPageController<LoyaltyTier>;

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage(): Signal<string> {
    return this.list.errorMessage;
  }

  readonly columns = translatedComputed(() => tierColumns(this.i18n));
  readonly statusLabels = translatedComputed(() => tierStatusLabels(this.i18n));
  readonly metricLabelMap = translatedComputed(() => metricLabels(this.i18n));
  readonly statusVariant = tierStatusVariant;

  /**
   * "No tiers yet" is only honest on page 1. Past it, the page is merely
   * empty — the URL is pointing beyond the data — so the way out is page 1.
   */
  readonly isPastFirstPage = computed(() => (this.page()?.pagination.current_page ?? 1) > 1);

  readonly emptyActionLabel = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role, this.permissions.tiersManage)
      ? this.i18n.instant('loyalty.tiers.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<LoyaltyTier>(
      { fetch: (query) => this.api.listTiers(query) },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
    );
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  goToFirstPage(): void {
    this.list.applyPage({ page: 1, per_page: this.page()?.pagination.per_page ?? 10 });
  }

  retry(): void {
    this.list.retry();
  }

  create(): void {
    void this.router.navigate(['/loyalty/tiers/new']);
  }

  editLink(row: LoyaltyTier): (string | number)[] {
    return ['/loyalty/tiers', row.public_id];
  }

  /** Integers on these rows, because the list returns raw models. */
  metricText(row: LoyaltyTier): string {
    const metric = typeof row.qualification_metric === 'number' ? row.qualification_metric : null;
    return metric === null
      ? this.i18n.instant('loyalty.emptyValue')
      : (this.metricLabelMap()[metric] ?? String(metric));
  }

  isActive(row: LoyaltyTier): boolean {
    return row.status === LoyaltyTierStatus.ACTIVE;
  }

  confirmDeactivate(row: LoyaltyTier): void {
    this.confirm.run(
      {
        title: 'loyalty.tiers.deactivate.title',
        body: 'loyalty.tiers.deactivate.prompt',
        bodyParams: { code: row.code },
        confirmLabel: 'loyalty.tiers.deactivate.confirm',
        destructive: true,
      },
      () => this.api.deactivateTier(row.public_id),
      {
        success: 'loyalty.tiers.deactivate.success',
        // The acknowledgement carries no new state, so the list is re-read.
        onSuccess: () => this.list.retry(),
      },
    );
  }
}
