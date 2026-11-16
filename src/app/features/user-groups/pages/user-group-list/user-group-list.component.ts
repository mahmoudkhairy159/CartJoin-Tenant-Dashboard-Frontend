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
import { UserGroup } from '@domain/models/price-list.model';
import {
  PRICE_LIST_PAGE_SIZE_OPTIONS,
  USER_GROUP_FILTER_SPEC,
  USER_GROUP_SORTABLE_COLUMNS,
  UserGroupFilters,
} from '@features/price-lists/models/price-list-filters.model';
import { USER_GROUP_PERMISSIONS } from '@features/price-lists/price-lists.permissions';
import { PriceListsApiService } from '@features/price-lists/services/price-lists-api.service';
import {
  defaultGroupLabels,
  userGroupColumns,
  userGroupFilters,
} from '@features/price-lists/pages/price-list-views';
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

/**
 * Named sets of customers, used to aim a price list at some of them.
 *
 * Its own route and nav entry, but it reuses the price-lists service, models
 * and permissions: the backend ships both resources in one module and one ACL
 * file, and a group exists to be pointed at by a list.
 */
@Component({
  selector: 'app-user-group-list',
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
  templateUrl: './user-group-list.component.html',
  styleUrl: './user-group-list.component.scss',
})
export class UserGroupListComponent implements OnInit {
  private readonly api = inject(PriceListsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = USER_GROUP_PERMISSIONS;

  private list!: ListPageController<UserGroup, UserGroupFilters>;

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

  readonly sortableColumns = USER_GROUP_SORTABLE_COLUMNS;
  readonly pageSizeOptions = PRICE_LIST_PAGE_SIZE_OPTIONS;

  readonly columns = translatedComputed(() => userGroupColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => userGroupFilters(this.i18n));
  readonly defaultLabels = translatedComputed(() => defaultGroupLabels(this.i18n));

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, this.permissionsMap.create)
      ? this.i18n.instant('userGroups.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<UserGroup, UserGroupFilters>(
      {
        filters: USER_GROUP_FILTER_SPEC,
        fetch: (query) => this.api.listUserGroups(query),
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
    void this.router.navigate(['/user-groups/new']);
  }

  detailLink(row: UserGroup): (string | number)[] {
    return ['/user-groups', row.id];
  }

  editLink(row: UserGroup): (string | number)[] {
    return ['/user-groups', row.id, 'edit'];
  }

  /**
   * A price list aimed at this group loses its audience when the group goes,
   * and no endpoint reports which lists those are, so the prompt warns in
   * general terms rather than naming them.
   */
  confirmDelete(row: UserGroup): void {
    this.confirm.run(
      {
        title: 'userGroups.delete.title',
        body: 'userGroups.delete.prompt',
        bodyParams: { name: row.name, count: row.member_count ?? 0 },
        confirmLabel: 'userGroups.actions.delete',
        destructive: true,
      },
      () => this.api.destroyUserGroup(row.id),
      {
        success: 'userGroups.delete.success',
        onSuccess: () => this.list.reload(),
        onError: (error) => {
          if (error.statusCode === 404) {
            this.toast.info('userGroups.delete.notFound');
            this.list.reload();
            return true;
          }
          return false;
        },
      },
    );
  }
}
