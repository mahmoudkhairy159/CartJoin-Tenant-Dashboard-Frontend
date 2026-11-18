import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  Signal,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ToastService } from '@core/notifications/toast.service';
import { TenantShippingProvider } from '@domain/models/shipping-provider.model';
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
  TENANT_SHIPPING_PROVIDER_FILTER_SPEC,
  TenantShippingProviderFilters,
} from '../../models/shipping-provider-filters.model';
import { ShippingProvidersApiService } from '../../services/shipping-providers-api.service';
import { SHIPPING_PROVIDER_PERMISSIONS } from '../../shipping-providers.permissions';
import {
  activeLabels,
  capabilityLabels,
  credentialLabels,
  providerColumns,
  providerFilters,
} from '../shipping-provider-views';

/**
 * The carriers this store has connected.
 *
 * Connected carriers are store-owned bindings; available choices come from
 * the separate tenant-safe connector feed. Vendor label permission is a
 * separate, explicitly controlled fulfillment policy.
 *
 * Every action is keyed by the **platform provider's** id, not the binding's —
 * see `shipping-providers-api.service.ts`.
 */
@Component({
  selector: 'app-shipping-provider-list',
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
  templateUrl: './shipping-provider-list.component.html',
  styleUrl: './shipping-provider-list.component.scss',
})
export class ShippingProviderListComponent implements OnInit {
  private readonly api = inject(ShippingProvidersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = SHIPPING_PROVIDER_PERMISSIONS;

  /** The toolbar's create control, mirrored into the empty state only when it is granted. */
  readonly emptyActionLabel = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role, this.permissionsMap.enable)
      ? this.i18n.instant('shippingProviders.actions.connect')
      : null,
  );

  /** The provider whose activate/deactivate call is in flight. */
  readonly togglingId = signal<number | null>(null);

  private list!: ListPageController<TenantShippingProvider, TenantShippingProviderFilters>;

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

  readonly columns = translatedComputed(() => providerColumns(this.i18n));
  readonly filterDefinitions = translatedComputed(() => providerFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => activeLabels(this.i18n));
  readonly configLabels = translatedComputed(() => credentialLabels(this.i18n));
  readonly capabilities = translatedComputed(() => capabilityLabels(this.i18n));

  ngOnInit(): void {
    this.list = new ListPageController<TenantShippingProvider, TenantShippingProviderFilters>(
      {
        filters: TENANT_SHIPPING_PROVIDER_FILTER_SPEC,
        fetch: (query) => this.api.listProviders(query),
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

  connect(): void {
    void this.router.navigate(['/shipping-providers/connect']);
  }

  credentialsLink(row: TenantShippingProvider): (string | number)[] {
    return ['/shipping-providers', row.provider_id, 'credentials'];
  }

  capabilityText(row: TenantShippingProvider): string {
    const parts: string[] = [];
    if (row.provider?.supports_labels) {
      parts.push(this.capabilities().labels);
    }
    if (row.provider?.supports_tracking) {
      parts.push(this.capabilities().tracking);
    }
    return parts.length > 0 ? parts.join(' · ') : this.capabilities().none;
  }

  /**
   * Activate and deactivate share `shipping-providers.enable` — one grant, so
   * one gate on both.
   */
  toggleActive(row: TenantShippingProvider): void {
    if (this.togglingId() !== null) {
      return;
    }

    const providerId = row.provider_id;
    const activating = row.is_active !== 1;
    this.togglingId.set(providerId);

    const request = activating
      ? this.api.activateProvider(providerId)
      : this.api.deactivateProvider(providerId);

    request.subscribe({
      next: () => {
        this.togglingId.set(null);
        this.toast.success(
          activating
            ? 'shippingProviders.toggle.activated'
            : 'shippingProviders.toggle.deactivated',
        );
        this.list.reload();
      },
      error: () => {
        this.togglingId.set(null);
        this.list.reload();
      },
    });
  }

  confirmVendorLabelPolicy(row: TenantShippingProvider): void {
    const enabled = row.vendor_label_purchase_enabled !== 1;
    this.confirm.run(
      {
        title: 'shippingProviders.vendorLabels.title',
        body: enabled
          ? 'shippingProviders.vendorLabels.enableBody'
          : 'shippingProviders.vendorLabels.disableBody',
        bodyParams: { name: row.provider?.name ?? `#${row.provider_id}` },
        confirmLabel: enabled
          ? 'shippingProviders.vendorLabels.allow'
          : 'shippingProviders.vendorLabels.block',
        destructive: !enabled,
      },
      () => this.api.updateVendorLabelPolicy(row.provider_id, enabled),
      {
        success: 'shippingProviders.vendorLabels.saved',
        onSuccess: () => this.list.reload(),
      },
    );
  }

  /**
   * Detaching drops the stored credentials with it — they are write-only and
   * cannot be read back first, so the prompt says so.
   */
  confirmDetach(row: TenantShippingProvider): void {
    this.confirm.run(
      {
        title: 'shippingProviders.detach.title',
        body: row.has_credentials
          ? 'shippingProviders.detach.promptWithCredentials'
          : 'shippingProviders.detach.prompt',
        bodyParams: { name: row.provider?.name ?? `#${row.provider_id}` },
        confirmLabel: 'shippingProviders.actions.detach',
        destructive: true,
      },
      () => this.api.detachProvider(row.provider_id),
      {
        success: 'shippingProviders.detach.success',
        onSuccess: () => this.list.reload(),
        onError: (error) => {
          if (error.statusCode === 404) {
            this.toast.info('shippingProviders.detach.notFound');
            this.list.reload();
            return true;
          }
          return false;
        },
      },
    );
  }
}
