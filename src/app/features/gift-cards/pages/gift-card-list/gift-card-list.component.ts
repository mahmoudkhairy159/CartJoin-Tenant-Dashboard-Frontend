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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { GiftCard } from '@domain/models/gift-card.model';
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
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { ListPageController } from '@shared/utils/list-page';
import { CurrencyLookupService } from '../../../currencies/services/currency-lookup.service';
import { GIFT_CARD_FILTER_SPEC, GiftCardFilters } from '../../models/gift-card-filters.model';
import { GiftCardsApiService } from '../../services/gift-cards-api.service';
import { GIFT_CARD_PERMISSIONS } from '../../gift-cards.permissions';
import {
  giftCardColumns,
  giftCardFilters,
  giftCardStatusLabels,
  giftCardStatusVariant,
  giftCardTypeLabels,
} from '../gift-card-views';

/**
 * Every gift card this store has issued or sold.
 *
 * **Nothing is sortable**: `listForTenant` applies `latest()` and never reads
 * `sortBy`, so newest-first is the only order the API offers and the toolbar
 * does not pretend otherwise.
 *
 * The export queues a real job but there is no route to poll or download it,
 * so the confirmation says the file will not arrive here.
 */
@Component({
  selector: 'app-gift-card-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    MoneyPipe,
    RouterLink,
    TranslatePipe,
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
  templateUrl: './gift-card-list.component.html',
  styleUrl: './gift-card-list.component.scss',
})
export class GiftCardListComponent implements OnInit {
  private readonly api = inject(GiftCardsApiService);
  private readonly currencies = inject(CurrencyLookupService);
  private readonly currencyLookup = inject(CurrencyLookup);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = GIFT_CARD_PERMISSIONS;

  private readonly currencySource: EntitySelectSource = (query) =>
    this.currencies.activeCurrencies({ search: query.search, per_page: query.per_page });

  private list!: ListPageController<GiftCard, GiftCardFilters>;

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

  /** Rows carry only `currency_id`, so the code comes from the session lookup. */
  private readonly currencyCode = (id: number): string =>
    this.currencyLookup.codeFor(id) ?? `#${id}`;

  readonly columns = translatedComputed(() =>
    giftCardColumns(this.i18n, this.locale, this.currencyCode),
  );
  readonly filterDefinitions = translatedComputed(() =>
    giftCardFilters(this.i18n, this.currencySource),
  );
  readonly statusLabels = translatedComputed(() => giftCardStatusLabels(this.i18n));
  readonly typeLabels = translatedComputed(() => giftCardTypeLabels(this.i18n));
  readonly statusVariant = giftCardStatusVariant;

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, this.permissionsMap.create)
      ? this.i18n.instant('giftCards.actions.issue')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<GiftCard, GiftCardFilters>(
      {
        filters: GIFT_CARD_FILTER_SPEC,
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

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  issue(): void {
    void this.router.navigate(['/gift-cards/new']);
  }

  detailLink(row: GiftCard): (string | number)[] {
    return ['/gift-cards', row.public_id];
  }

  currencyText(id: number): string {
    return this.currencyCode(id);
  }

  /**
   * Queues `ExportGiftCardsJob` and answers a job id.
   *
   * There is no status or download route to follow it with, so the prompt says
   * the file is prepared in the background and does not arrive here — the same
   * situation the invoice export is in.
   */
  confirmExport(): void {
    this.confirm.run(
      {
        title: 'giftCards.export.title',
        body: 'giftCards.export.prompt',
        confirmLabel: 'giftCards.export.confirm',
        destructive: false,
      },
      () => this.api.startExport(),
      { success: 'giftCards.export.queued' },
    );
  }
}
