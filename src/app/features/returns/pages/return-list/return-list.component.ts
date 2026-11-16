import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { HttpContext } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { SKIP_FORBIDDEN_TOAST } from '@core/interceptors/error.interceptor';
import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { translatedComputed } from '@core/i18n/translated-computed';
import { OrderReturn } from '@domain/models/order-return.model';
import { AlertComponent } from '@shared/components/alert/alert.component';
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
import { RETURN_PERMISSIONS } from '../../returns.permissions';
import { RETURN_FILTER_SPEC, ReturnFilters } from '../../models/return-filters.model';
import { ReturnsApiService } from '../../services/returns-api.service';
import {
  returnColumns,
  returnFilters,
  returnStatusLabels,
  returnStatusVariant,
} from '../return-views';

/**
 * Returns the store has to deal with.
 *
 * The return window is read from `GET /return-policy` and shown as context,
 * because it is the number that decides whether a pending return should have
 * been accepted at all. It is **read-only** — the route has no write half, so
 * the banner states the window rather than offering to change it.
 */
@Component({
  selector: 'app-return-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    BidiTranslateComponent,
    TranslatePipe,
    AlertComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './return-list.component.html',
  styleUrl: './return-list.component.scss',
})
export class ReturnListComponent implements OnInit {
  /** Lets an order or customer page embed this list scoped to itself. */
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  private readonly api = inject(ReturnsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = RETURN_PERMISSIONS;

  /** Null until it loads, and stays null if the role cannot read the policy. */
  readonly returnWindowDays = signal<number | null>(null);

  private list!: ListPageController<OrderReturn, ReturnFilters>;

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

  readonly columns = translatedComputed(() => returnColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => returnFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => returnStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('returns.emptyValue'));
  readonly statusVariant = returnStatusVariant;

  ngOnInit(): void {
    this.loadPolicy();

    this.list = new ListPageController<OrderReturn, ReturnFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: RETURN_FILTER_SPEC,
        fetch: (query) => this.api.list(query),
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

  detailLink(row: OrderReturn): (string | number)[] {
    return ['/returns', row.id];
  }

  /**
   * Best-effort: the policy sits behind `return_policy.manage`, a key a role
   * handling returns may well not hold. A failure leaves the banner off rather
   * than blocking the list.
   */
  private loadPolicy(): void {
    this.api
      .policy({
        // A role handling returns may well not hold `return_policy.manage`.
        context: new HttpContext().set(SKIP_FORBIDDEN_TOAST, true).set(SKIP_GLOBAL_LOADING, true),
      })
      .pipe(
        tap((policy) => this.returnWindowDays.set(policy?.return_window_days ?? null)),
        catchError(() => of(undefined)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}
