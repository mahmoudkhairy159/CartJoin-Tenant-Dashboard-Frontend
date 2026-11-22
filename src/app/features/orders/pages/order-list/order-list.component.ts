import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import { SavedViewsComponent, type SavedListView } from '@cartjoin/dashboard-core/saved-views';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  LOCALE_ID,
  OnInit,
  Signal,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, forkJoin, map, of, Subscription } from 'rxjs';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiClient } from '@core/api/api-client.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { OrderListItem } from '@domain/models/order.model';
import { INVOICE_PERMISSIONS } from '@features/invoices/invoices.permissions';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { ExportButtonComponent, type ExportButtonApi } from '@shared/components/export-button/export-button.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { ORDER_PERMISSIONS } from '../../orders.permissions';
import { ORDER_FILTER_SPEC, OrderFilters } from '../../models/order-filters.model';
import { ORDER_PAGE_SIZE, OrdersApiService } from '../../services/orders-api.service';
import {
  orderColumns,
  orderFilters,
  orderStatusLabels,
  orderStatusVariant,
  paymentStatusLabels,
  paymentStatusVariant,
  shippingStatusLabels,
  shippingStatusVariant,
} from '../order-views';

/**
 * Orders placed with this store.
 *
 * **No page-size selector either** — the backend hardcodes 15 and ignores
 * `per_page`, so a selector would be a control that silently does nothing.
 */
@Component({
  selector: 'app-order-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    SavedViewsComponent,
    MatCheckboxModule,
    ActionButtonComponent,
    HasPermissionDirective,
    ExportButtonComponent,
    RowActionComponent,
    MoneyPipe,
    TranslatePipe,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './order-list.component.html',
  styleUrl: './order-list.component.scss',
})
export class OrderListComponent implements OnInit {
  /** Lets a customer or vendor page embed this list scoped to itself. */
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  private readonly api = inject(OrdersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly session = inject(SessionStore);
  private readonly currencyLookup = inject(CurrencyLookup);
  private readonly transport = inject(ApiClient);
  private readonly filterBar = viewChild(FilterBarComponent);

  readonly permissionsMap = ORDER_PERMISSIONS;
  readonly invoicePermissions = INVOICE_PERMISSIONS;
  readonly pageSize = ORDER_PAGE_SIZE;

  private list!: ListPageController<OrderListItem, OrderFilters>;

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

  readonly columns = translatedComputed(() =>
    orderColumns(this.i18n, this.locale, (row) => this.currencyCode(row)),
  );

  currencyCode(row: OrderListItem): string | undefined {
    return row.currency?.code?.trim() || this.currencyLookup.codeFor(row.currency_id);
  }
  readonly filterDefinitions = translatedComputed(() => orderFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => orderStatusLabels(this.i18n));
  readonly paymentLabels = translatedComputed(() => paymentStatusLabels(this.i18n));
  readonly shippingLabels = translatedComputed(() => shippingStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('orders.emptyValue'));
  readonly savedViewScope = computed(() => {
    const actor = this.session.tenantAdmin();
    return actor?.tenant_id ? `tenant.orders.${actor.id}.${actor.tenant_id}` : null;
  });
  readonly savedViewLabels = translatedComputed(() => ({
    views: this.i18n.instant('savedViews.views'),
    name: this.i18n.instant('savedViews.name'),
    save: this.i18n.instant('savedViews.save'),
    remove: this.i18n.instant('savedViews.remove'),
    unavailable: this.i18n.instant('savedViews.unavailable'),
  }));
  readonly captureSavedViewFilters = (): FilterBarQuery =>
    this.filterBar()?.currentQuery() ?? this.filterQuery();
  readonly selectedIds = linkedSignal(() => {
    this.page();
    return [] as number[];
  });
  readonly documentsBusy = signal(false);
  readonly documentResults = signal<readonly { order: string; status: 'ready' | 'pending' | 'unavailable' | 'failed'; url: string | null }[]>([]);
  private readonly documentUrls = new Set<string>();
  private documentRequest?: Subscription;
  readonly exportApi: ExportButtonApi = {
    start: () => this.api.startExport(this.list.query(), this.selectedIds()),
    status: (id) => this.api.exportStatus(id),
    download: (id) => this.api.downloadExport(id),
  };

  readonly statusVariant = orderStatusVariant;
  readonly paymentVariant = paymentStatusVariant;
  readonly shippingVariant = shippingStatusVariant;

  ngOnInit(): void {
    this.list = new ListPageController<OrderListItem, OrderFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: ORDER_FILTER_SPEC,
        fetch: (query) => this.api.list(query),
      },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
    );
    effect(() => {
      this.selectedIds();
      this.savedViewScope();
      untracked(() => this.clearDocuments());
    }, { injector: this.injector });
    this.destroyRef.onDestroy(() => this.clearDocuments());
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  restoreView(view: SavedListView): void {
    this.filterBar()?.cancelPendingSearch();
    this.list.applyFilters(view.filters);
  }

  toggleSelection(id: number): void {
    this.selectedIds.update((ids) => ids.includes(id) ? ids.filter((selected) => selected !== id) : [...ids, id]);
  }

  prepareDocuments(): void {
    if (this.documentsBusy()) return;
    const selected = this.page()?.items.filter((item) => this.selectedIds().includes(item.id)) ?? [];
    if (selected.length === 0) return;
    this.clearDocuments();
    const invoices = [...new Set(selected.flatMap((order) => order.invoice_id ? [order.invoice_id] : []))];
    if (invoices.length === 0) {
      this.documentResults.set(selected.map((order) => ({ order: order.order_number, status: 'unavailable', url: null })));
      return;
    }
    this.documentsBusy.set(true);
    this.documentRequest = forkJoin(invoices.map((invoice) => this.transport.getBlob(`invoices/${invoice}/pdf`).pipe(
      map((blob) => {
        if (blob.type !== 'application/pdf') return { invoice, status: 'pending' as const, url: null };
        const url = URL.createObjectURL(blob);
        this.documentUrls.add(url);
        return { invoice, status: 'ready' as const, url };
      }),
      catchError(() => of({ invoice, status: 'failed' as const, url: null })),
    ))).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.documentsBusy.set(false)),
    ).subscribe((results) => {
      this.documentResults.set(selected.map((order) => {
        const document = results.find((candidate) => candidate.invoice === order.invoice_id);
        return { order: order.order_number, status: document?.status ?? 'unavailable', url: document?.url ?? null };
      }));
    });
  }

  private clearDocuments(): void {
    this.documentRequest?.unsubscribe();
    for (const url of this.documentUrls) URL.revokeObjectURL(url);
    this.documentUrls.clear();
    this.documentResults.set([]);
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

  detailLink(row: OrderListItem): (string | number)[] {
    return ['/orders', row.id];
  }
}
