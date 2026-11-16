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
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ToastService } from '@core/notifications/toast.service';
import { ProviderRateQuote } from '@domain/models/shipping-provider.model';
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
import {
  PROVIDER_RATE_QUOTE_FILTER_SPEC,
  ProviderRateQuoteFilters,
} from '../../models/shipping-provider-filters.model';
import { ShippingProvidersApiService } from '../../services/shipping-providers-api.service';
import { SHIPPING_RATE_QUOTE_PERMISSIONS } from '../../shipping-providers.permissions';
import { expiryLabels, rateQuoteColumns, rateQuoteFilters } from '../shipping-provider-views';

/**
 * Prices carriers have quoted.
 *
 * These are **recorded, not fetched** — this guard has no "ask the carrier"
 * route — so the create form is the operator writing down a quote obtained
 * elsewhere. A quote is created and deleted; there is no update route, so no
 * edit action.
 */
@Component({
  selector: 'app-rate-quote-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    MoneyPipe,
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
  templateUrl: './rate-quote-list.component.html',
  styleUrl: './rate-quote-list.component.scss',
})
export class RateQuoteListComponent implements OnInit {
  private readonly api = inject(ShippingProvidersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = SHIPPING_RATE_QUOTE_PERMISSIONS;

  private readonly providerSource: EntitySelectSource = (query) =>
    this.api.providerOptions({ search: query.search });

  private list!: ListPageController<ProviderRateQuote, ProviderRateQuoteFilters>;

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

  readonly columns = translatedComputed(() => rateQuoteColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() =>
    rateQuoteFilters(this.i18n, this.providerSource),
  );
  readonly expiryChipLabels = translatedComputed(() => expiryLabels(this.i18n));

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, this.permissionsMap.create)
      ? this.i18n.instant('shippingRateQuotes.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<ProviderRateQuote, ProviderRateQuoteFilters>(
      {
        filters: PROVIDER_RATE_QUOTE_FILTER_SPEC,
        fetch: (query) => this.api.listRateQuotes(query),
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
    void this.router.navigate(['/shipping-rate-quotes/new']);
  }

  confirmDelete(row: ProviderRateQuote): void {
    this.confirm.run(
      {
        title: 'shippingRateQuotes.delete.title',
        body: 'shippingRateQuotes.delete.prompt',
        bodyParams: { amount: row.amount },
        confirmLabel: 'shippingRateQuotes.actions.delete',
        destructive: true,
      },
      () => this.api.destroyRateQuote(row.id),
      {
        success: 'shippingRateQuotes.delete.success',
        onSuccess: () => this.list.reload(),
        onError: (error) => {
          if (error.statusCode === 404) {
            this.toast.info('shippingRateQuotes.delete.notFound');
            this.list.reload();
            return true;
          }
          return false;
        },
      },
    );
  }
}
