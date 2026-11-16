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
import { PaymentGateway } from '@domain/models/payment.model';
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
import { PAYMENT_GATEWAY_PERMISSIONS } from '../../payments.permissions';
import {
  PAYMENT_GATEWAY_FILTER_SPEC,
  PaymentGatewayFilters,
} from '../../models/payment-filters.model';
import { PaymentsApiService } from '../../services/payments-api.service';
import { activeLabels, credentialLabels, gatewayColumns, gatewayFilters } from '../payment-views';

/**
 * How the store takes money.
 *
 * One gateway per provider, so a store with all three configured has nothing
 * left to add — the create button stays, because the backend is the authority
 * on that and a 422 explains it better than a silently missing button would.
 */
@Component({
  selector: 'app-payment-gateway-list',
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
  templateUrl: './payment-gateway-list.component.html',
  styleUrl: './payment-gateway-list.component.scss',
})
export class PaymentGatewayListComponent implements OnInit {
  private readonly api = inject(PaymentsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = PAYMENT_GATEWAY_PERMISSIONS;

  private list!: ListPageController<PaymentGateway, PaymentGatewayFilters>;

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

  readonly columns = translatedComputed(() => gatewayColumns(this.i18n));
  readonly filterDefinitions = translatedComputed(() => gatewayFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => activeLabels(this.i18n));
  readonly configLabels = translatedComputed(() => credentialLabels(this.i18n));

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, this.permissionsMap.create)
      ? this.i18n.instant('paymentGateways.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<PaymentGateway, PaymentGatewayFilters>(
      {
        filters: PAYMENT_GATEWAY_FILTER_SPEC,
        fetch: (query) => this.api.listGateways(query),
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
    void this.router.navigate(['/payment-gateways/new']);
  }

  editLink(row: PaymentGateway): (string | number)[] {
    return ['/payment-gateways', row.id, 'edit'];
  }

  /**
   * Deleting a gateway takes its stored credentials with it — they are
   * write-only and cannot be read back, so there is nothing to copy first.
   */
  confirmDelete(row: PaymentGateway): void {
    this.confirm.run(
      {
        title: 'paymentGateways.delete.title',
        body: row.has_config
          ? 'paymentGateways.delete.promptWithConfig'
          : 'paymentGateways.delete.prompt',
        bodyParams: { name: row.label },
        confirmLabel: 'paymentGateways.actions.delete',
        destructive: true,
      },
      () => this.api.destroyGateway(row.id),
      {
        success: 'paymentGateways.delete.success',
        onSuccess: () => this.list.reload(),
        onError: (error) => {
          if (error.statusCode === 404) {
            this.toast.info('paymentGateways.delete.notFound');
            this.list.reload();
            return true;
          }
          return false;
        },
      },
    );
  }
}
