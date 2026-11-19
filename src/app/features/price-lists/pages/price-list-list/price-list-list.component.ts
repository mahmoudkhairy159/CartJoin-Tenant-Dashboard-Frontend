import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import { HttpContext } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { SKIP_FORBIDDEN_TOAST } from '@core/interceptors/error.interceptor';
import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ToastService } from '@core/notifications/toast.service';
import { PriceList } from '@domain/models/price-list.model';
import { ReferenceApiService } from '@features/reference/services/reference-api.service';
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
import { PRICE_LIST_PERMISSIONS } from '../../price-lists.permissions';
import {
  PRICE_LIST_FILTER_SPEC,
  PRICE_LIST_PAGE_SIZE_OPTIONS,
  PRICE_LIST_SORTABLE_COLUMNS,
  PriceListFilters,
} from '../../models/price-list-filters.model';
import { PriceListsApiService } from '../../services/price-lists-api.service';
import {
  effectiveState,
  effectiveStatusLabels,
  effectiveStatusVariant,
  priceListColumns,
  priceListFilters,
  validityLabel,
} from '../price-list-views';

/** A store has a handful of groups, not thousands. One page labels them all. */
const GROUP_LOOKUP_PAGE_SIZE = 100;

/**
 * Negotiated price lists.
 *
 * The audience column resolves `user_group_id` against the group list, which is
 * loaded once. A list with no group is tenant-wide, and says "everyone" rather
 * than showing a dash — the difference matters, and a dash reads as missing
 * data.
 */
@Component({
  selector: 'app-price-list-list',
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
  templateUrl: './price-list-list.component.html',
  styleUrl: './price-list-list.component.scss',
})
export class PriceListListComponent implements OnInit {
  private readonly api = inject(PriceListsApiService);
  private readonly reference = inject(ReferenceApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = PRICE_LIST_PERMISSIONS;

  private readonly groupNames = signal<ReadonlyMap<number, string>>(new Map());

  private list!: ListPageController<PriceList, PriceListFilters>;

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

  readonly sortableColumns = PRICE_LIST_SORTABLE_COLUMNS;
  readonly pageSizeOptions = PRICE_LIST_PAGE_SIZE_OPTIONS;

  readonly columns = translatedComputed(() =>
    priceListColumns(this.i18n, this.locale, (id) =>
      typeof id === 'number' ? (this.groupNames().get(id) ?? null) : null,
    ),
  );

  readonly filterDefinitions = translatedComputed(() =>
    priceListFilters(
      this.i18n,
      (query) =>
        this.api.userGroupOptionsSource({ search: query.search, per_page: query.per_page }),
      (query) => this.reference.currencyOptions({ search: query.search, per_page: query.per_page }),
    ),
  );

  readonly statusLabels = translatedComputed(() => effectiveStatusLabels(this.i18n));
  readonly effectiveState = effectiveState;
  readonly effectiveStatusVariant = effectiveStatusVariant;

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, this.permissionsMap.create)
      ? this.i18n.instant('priceLists.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.loadGroupNames();

    this.list = new ListPageController<PriceList, PriceListFilters>(
      {
        filters: PRICE_LIST_FILTER_SPEC,
        fetch: (query) => this.api.listPriceLists(query),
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
    void this.router.navigate(['/price-lists/new']);
  }

  detailLink(row: PriceList): (string | number)[] {
    return ['/price-lists', row.id];
  }

  editLink(row: PriceList): (string | number)[] {
    return ['/price-lists', row.id, row.versioned ? 'versions' : 'edit'];
  }

  window(row: PriceList): string {
    return validityLabel(row, this.i18n, this.locale);
  }

  confirmDelete(row: PriceList): void {
    if (row.versioned) return;
    this.confirm.run(
      {
        title: 'priceLists.delete.title',
        body: 'priceLists.delete.prompt',
        bodyParams: { name: row.name },
        confirmLabel: 'priceLists.actions.delete',
        destructive: true,
      },
      () => this.api.destroyPriceList(row.id, row.revision),
      {
        success: 'priceLists.delete.success',
        onSuccess: () => this.list.reload(),
        onError: (error) => {
          if (error.statusCode === 409) {
            this.toast.error(error.message);
            this.list.reload();
            return true;
          }
          if (error.statusCode === 404) {
            this.toast.info('priceLists.delete.notFound');
            this.list.reload();
            return true;
          }
          return false;
        },
      },
    );
  }

  /**
   * Best-effort: a role with `price_lists.show` but not `user_groups.show` gets
   * a 403 here, and the audience column falls back to the bare id rather than
   * the screen failing.
   */
  private loadGroupNames(): void {
    this.api
      .listUserGroups(
        { per_page: GROUP_LOOKUP_PAGE_SIZE },
        {
          context: new HttpContext().set(SKIP_FORBIDDEN_TOAST, true).set(SKIP_GLOBAL_LOADING, true),
        },
      )
      .pipe(
        tap((page) => {
          const next = new Map<number, string>();
          for (const group of page?.items ?? []) {
            next.set(group.id, group.name);
          }
          this.groupNames.set(next);
        }),
        catchError(() => of(undefined)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}
