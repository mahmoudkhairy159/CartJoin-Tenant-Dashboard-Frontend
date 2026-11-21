import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { LOCALE_ID, ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { User } from '@domain/models/user.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableComponent,
  DataTableSort,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  ExportButtonComponent,
  ExportButtonApi,
} from '@shared/components/export-button/export-button.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterBarSortDefinition,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import {
  ImportDialogComponent,
  ImportDialogData,
} from '@shared/components/import-dialog/import-dialog.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { MediaCellComponent } from '@shared/components/media-cell/media-cell.component';
import { exportButtonApi, importDialogApi } from '@shared/utils/crud-adapters';
import { validateUserImportFile } from '@shared/validators/user.validators';
import { ListPageController } from '@shared/utils/list-page';
import { USERS_PERMISSIONS } from '../../users.permissions';
import { USER_FILTER_SPEC, UserFilters, UserListQuery } from '../../models/user-filters.model';
import { UsersApiService } from '../../services/users-api.service';
import { createUserActions } from '../../user-actions';
import { userActiveLabels, userBlockedLabels } from '../../user-status-labels';
import { USER_SORTABLE_COLUMNS, userColumns } from './user-list-view';

@Component({
  selector: 'app-user-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
    HasPermissionDirective,
    ActionButtonComponent,
    DataTableComponent,
    DataTableCellDirective,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    ExportButtonComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
    MediaCellComponent,
  ],
  templateUrl: './user-list.component.html',
  styleUrl: './user-list.component.scss',
})
export class UserListComponent {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly usersApi = inject(UsersApiService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly locale = inject(LOCALE_ID);
  private readonly actions = createUserActions(this.usersApi);

  /** URL-driven list pipeline shared with every other feature list page. */
  private readonly list = new ListPageController<User, UserFilters>({
    fixedFilters: this.relatedScope ?? undefined,
    fetch: (query) => this.usersApi.list(query as UserListQuery),
    filters: USER_FILTER_SPEC,
  });

  readonly showPermission = USERS_PERMISSIONS.show;
  readonly createPermission = USERS_PERMISSIONS.create;
  readonly updatePermission = USERS_PERMISSIONS.update;
  readonly destroyPermission = USERS_PERMISSIONS.destroy;
  readonly exportPermission = USERS_PERMISSIONS.export;
  readonly importPermission = USERS_PERMISSIONS.import;
  readonly sortableColumns = USER_SORTABLE_COLUMNS;

  /** Export carries the current filters so the file matches the screen. */
  readonly exportApi: ExportButtonApi = exportButtonApi(this.usersApi, () => this.query());

  readonly importDialogData: ImportDialogData = {
    api: importDialogApi(this.usersApi),
    titleKey: 'users.import.title',
    overrideLabelKey: 'users.import.overrideLabel',
    fileValidator: validateUserImportFile,
    templateKey: 'users',
  };

  readonly query = this.list.query;
  readonly status = this.list.status;
  readonly page = this.list.page;
  readonly errorMessage = this.list.errorMessage;
  readonly sortState = this.list.sortState;
  readonly filterQuery = this.list.filterQuery;
  readonly isFiltered = this.list.isFiltered;
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, this.createPermission)
      ? this.i18n.instant('users.actions.create')
      : null,
  );

  readonly activeLabels = translatedComputed(() => userActiveLabels(this.i18n));
  readonly blockedLabels = translatedComputed(() => userBlockedLabels(this.i18n));
  readonly filters = translatedComputed<readonly FilterDefinition[]>(() => [
    {
      // Whitelisted by the tenant controller and not the admin one, so this
      // filter has no counterpart on the platform-admin screen.
      key: 'isActive',
      label: this.i18n.instant('users.filters.active'),
      options: [
        { label: this.i18n.instant('status.active'), value: 1 },
        { label: this.i18n.instant('status.inactive'), value: 0 },
      ],
    },
    {
      key: 'blocked',
      label: this.i18n.instant('users.filters.blocked'),
      options: [
        { label: this.i18n.instant('users.status.blocked'), value: 1 },
        { label: this.i18n.instant('users.status.notBlocked'), value: 0 },
      ],
    },
    {
      key: 'verified',
      label: this.i18n.instant('users.filters.verified'),
      options: [
        { label: this.i18n.instant('users.status.verified'), value: 1 },
        { label: this.i18n.instant('users.status.unverified'), value: 0 },
      ],
    },
    {
      // `whereBetween('created_at', $dates)`; the query record splits the
      // `from,to` scalar into the indexed pair Laravel needs.
      kind: 'text',
      key: 'createdBetween',
      label: this.i18n.instant('users.filters.createdBetween'),
      placeholder: this.i18n.instant('users.filters.createdBetweenPlaceholder'),
      dir: 'ltr',
    },
  ]);
  readonly sortDefinition = translatedComputed<FilterBarSortDefinition>(() => ({
    fieldLabel: this.i18n.instant('users.list.sort.field'),
    directionLabel: this.i18n.instant('users.list.sort.direction'),
    noneLabel: this.i18n.instant('users.list.sort.none'),
    ascendingLabel: this.i18n.instant('users.list.sort.asc'),
    descendingLabel: this.i18n.instant('users.list.sort.desc'),
    options: [
      { value: 'id', label: this.i18n.instant('users.list.sort.id') },
      { value: 'created_at', label: this.i18n.instant('users.list.sort.createdAt') },
      { value: 'updated_at', label: this.i18n.instant('users.list.sort.updatedAt') },
      { value: 'email', label: this.i18n.instant('users.list.columns.email') },
      { value: 'phone', label: this.i18n.instant('users.list.columns.phone') },
      { value: 'is_active', label: this.i18n.instant('users.list.columns.active') },
    ],
  }));
  readonly columns = translatedComputed(() =>
    userColumns(this.i18n, this.locale, this.activeLabels(), this.blockedLabels()),
  );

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

  goToCreate(): void {
    void this.router.navigate(['/users/new']);
  }

  openImportDialog(): void {
    this.dialog.open<ImportDialogComponent, ImportDialogData, void>(ImportDialogComponent, {
      data: this.importDialogData,
    });
  }

  confirmToggleActive(user: User): void {
    this.actions.confirmToggleActive(user, { onSuccess: () => this.list.reload() });
  }

  confirmDelete(user: User): void {
    this.actions.confirmDelete(user, { onSuccess: () => this.list.reload() });
  }
}
