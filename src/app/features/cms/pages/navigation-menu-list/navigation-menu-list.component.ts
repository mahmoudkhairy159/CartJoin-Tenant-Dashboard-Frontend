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
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { NavigationMenu } from '@domain/models/cms.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
  DataTableSort,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { createCmsActions } from '../../cms-actions';
import {
  CMS_PAGE_SIZE_OPTIONS,
  NAVIGATION_MENU_FILTER_SPEC,
  NAVIGATION_MENU_SORTABLE_COLUMNS,
  NavigationMenuFilters,
} from '../../models/cms-filters.model';
import { NAVIGATION_MENU_PERMISSIONS } from '../../cms.permissions';
import { NavigationMenusApiService } from '../../services/cms-api.service';
import { activeLabels } from '../cms-views';

/**
 * The store's navigation menus, one per storefront location.
 *
 * `location` is the machine key a storefront renders against (`header`,
 * `footer`), so it is filtered as free text rather than a select: nothing on
 * this guard enumerates the locations a theme actually asks for.
 *
 * The item count comes from the index's eager-loaded `items` relation, so it
 * reads a dash when the relation is absent rather than claiming zero.
 */
@Component({
  selector: 'app-navigation-menu-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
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
  templateUrl: './navigation-menu-list.component.html',
  styleUrl: './navigation-menu-list.component.scss',
})
export class NavigationMenuListComponent implements OnInit {
  private readonly api = inject(NavigationMenusApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);

  private readonly actions = createCmsActions('navigationMenus', {
    destroy: (id) => this.api.destroy(id),
    changeVisibility: (target) =>
      this.api.changeVisibility(target.id, target.revision, target.active),
  });

  readonly permissions = NAVIGATION_MENU_PERMISSIONS;
  readonly pageSizeOptions = CMS_PAGE_SIZE_OPTIONS;
  readonly togglingId = this.actions.togglingId;

  private list!: ListPageController<NavigationMenu, NavigationMenuFilters>;

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage(): Signal<string> {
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

  readonly sortableColumns = NAVIGATION_MENU_SORTABLE_COLUMNS;

  readonly statusLabels = translatedComputed(() => activeLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('cmsPages.emptyValue'));
  readonly hasRowActions = computed(() => {
    const role = this.session.tenantAdmin()?.role;
    return [this.permissions.update, this.permissions.destroy].some((key) =>
      this.permissionService.has(role, key),
    );
  });

  readonly columns = translatedComputed<readonly DataTableColumn<NavigationMenu>[]>(() => {
    const dash = this.i18n.instant('cmsPages.emptyValue');

    return [
      {
        // The headline cell is the record link: `:id` is guarded by `show`,
        // the same key this list already needs, so it never dead-ends.
        reference: (row) => ({ type: 'navigation-menu' as const, id: row.id }),
        key: 'name',
        header: this.i18n.instant('navigationMenus.columns.name'),
      },
      {
        key: 'location',
        header: this.i18n.instant('navigationMenus.columns.location'),
        cell: (row) => row.location ?? dash,
      },
      {
        // From the eager-loaded relation; a dash means "not reported".
        key: 'items',
        header: this.i18n.instant('navigationMenus.columns.items'),
        cell: (row) => row.items?.length ?? dash,
        align: 'end',
      },
      { key: 'is_active', header: this.i18n.instant('navigationMenus.columns.status') },
      ...(this.hasRowActions()
        ? [
            {
              key: 'actions',
              header: this.i18n.instant('table.columns.actions'),
              align: 'end' as const,
            },
          ]
        : []),
    ];
  });

  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() => [
    {
      kind: 'text',
      key: 'location',
      label: this.i18n.instant('navigationMenus.filters.location'),
      placeholder: this.i18n.instant('navigationMenus.filters.locationPlaceholder'),
      dir: 'ltr',
    },
    {
      key: 'isActive',
      label: this.i18n.instant('navigationMenus.filters.status'),
      options: [
        { label: this.i18n.instant('status.active'), value: 1 },
        { label: this.i18n.instant('status.inactive'), value: 0 },
      ],
    },
    {
      // `whereBetween('created_at', $dates)`. The URL carries the pair as one
      // `from,to` scalar and the API service splits it into the
      // `dateRange[0]`/`dateRange[1]` array Laravel requires.
      kind: 'date-range',
      key: 'dateRange',
      label: this.i18n.instant('navigationMenus.filters.dateRange'),
    },
  ]);

  readonly emptyActionLabel = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role, this.permissions.create)
      ? this.i18n.instant('navigationMenus.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<NavigationMenu, NavigationMenuFilters>(
      {
        filters: NAVIGATION_MENU_FILTER_SPEC,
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
    void this.router.navigate(['/cms/navigation-menus/new']);
  }

  editLink(row: NavigationMenu): (string | number)[] {
    return ['/cms/navigation-menus', row.id, 'edit'];
  }

  confirmDelete(row: NavigationMenu): void {
    // Deleting a menu deletes its items with it, in one transaction.
    this.actions.confirmDelete(
      { id: row.id, label: row.name ?? row.location },
      { onSuccess: () => this.list.retry() },
    );
  }

  toggleActive(row: NavigationMenu): void {
    if (row.moderation_held_at) return;
    this.actions.toggleActive(
      {
        id: row.id,
        label: row.name ?? row.location,
        active: row.is_active !== 1,
        revision: row.revision ?? 0,
      },
      { onSuccess: () => this.list.retry() },
    );
  }
}
