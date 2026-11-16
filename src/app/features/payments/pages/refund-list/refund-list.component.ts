import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  inject,
} from '@angular/core';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Refund } from '@domain/models/payment.model';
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
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { REFUND_FILTER_SPEC, RefundFilters } from '../../models/payment-filters.model';
import { PaymentsApiService } from '../../services/payments-api.service';
import {
  refundColumns,
  refundFilters,
  refundStatusLabels,
  refundStatusVariant,
} from '../payment-views';

/**
 * Money going back.
 *
 * Each row is one **leg**: a refund request against an order can split across
 * several payments, and each source is settled separately. That is why the list
 * is keyed by order rather than by request.
 *
 * There is no create button here — a refund is raised against an order, so it
 * starts from the order.
 */
@Component({
  selector: 'app-refund-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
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
  templateUrl: './refund-list.component.html',
  styleUrl: './refund-list.component.scss',
})
export class RefundListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  private readonly api = inject(PaymentsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  private list!: ListPageController<Refund, RefundFilters>;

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

  readonly columns = translatedComputed(() => refundColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => refundFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => refundStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('payments.emptyValue'));
  readonly statusVariant = refundStatusVariant;

  ngOnInit(): void {
    this.list = new ListPageController<Refund, RefundFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: REFUND_FILTER_SPEC,
        fetch: (query) => this.api.listRefunds(query),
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

  detailLink(row: Refund): (string | number)[] {
    return ['/refunds', row.id];
  }
}
