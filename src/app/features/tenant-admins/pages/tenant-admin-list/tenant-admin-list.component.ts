import { PlanActionStatusComponent, TenantFeatureAccessStore } from '@core/authorization/tenant-feature-access.store';
import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  Signal,
  computed,
  inject,
  input,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, map, of } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { TenantAdminListItem } from '@domain/models/tenant-admin.model';
import { TenantRoleListItem } from '@domain/models/tenant-role.model';
import { TenantRolesApiService } from '@features/tenant-roles/services/tenant-roles-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableComponent,
  DataTableSort,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import {
  EntitySelectQuery,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  ExportButtonApi,
  ExportButtonComponent,
} from '@shared/components/export-button/export-button.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterBarSortDefinition,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';
import { exportButtonApi } from '@shared/utils/crud-adapters';
import { ListPageController } from '@shared/utils/list-page';
import {
  TenantAdminFilters,
  TenantAdminListQuery,
  TENANT_ADMIN_FILTER_SPEC,
  TENANT_ADMIN_PAGE_SIZE_OPTIONS,
  TENANT_ADMIN_SORTABLE_COLUMNS,
} from '../../models/tenant-admin-filters.model';
import { TenantAdminsApiService } from '../../services/tenant-admins-api.service';
import { TENANT_ADMIN_PERMISSIONS } from '../../tenant-admins.permissions';
import { createTenantAdminActions } from '../../tenant-admin-actions';
import {
  tenantAdminActiveLabels,
  tenantAdminBlockedLabels,
  tenantAdminColumns,
} from './tenant-admin-list-view';

@Component({
  selector: 'app-tenant-admin-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PlanActionStatusComponent,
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
    UserInfoComponent,
  ],
  templateUrl: './tenant-admin-list.component.html',
  styleUrl: './tenant-admin-list.component.scss',
})
export class TenantAdminListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly adminsApi = inject(TenantAdminsApiService);
  private readonly rolesApi = inject(TenantRolesApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  readonly access = inject(TenantFeatureAccessStore);
  private readonly actions = createTenantAdminActions(this.adminsApi);

  private list!: ListPageController<TenantAdminListItem, TenantAdminFilters>;
  readonly showPermission = TENANT_ADMIN_PERMISSIONS.show;
  readonly createPermission = TENANT_ADMIN_PERMISSIONS.create;
  readonly updatePermission = TENANT_ADMIN_PERMISSIONS.update;
  readonly destroyPermission = TENANT_ADMIN_PERMISSIONS.destroy;
  readonly exportPermission = TENANT_ADMIN_PERMISSIONS.export;
  /** Export carries the current filters so the file matches the screen. */
  readonly exportApi: ExportButtonApi = exportButtonApi(this.adminsApi, () => this.query());
  readonly sortableColumns = TENANT_ADMIN_SORTABLE_COLUMNS;
  readonly pageSizeOptions = TENANT_ADMIN_PAGE_SIZE_OPTIONS;
  get query() {
    return this.list.query;
  }
  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }
  get sortState() {
    return this.list.sortState;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }
  readonly isFiltered = computed(() => {
    if (this.relatedScope) return this.list.isFiltered();
    const query = this.query();
    return Boolean(
      query.search ||
      query.roleId !== undefined ||
      query.isActive !== undefined ||
      query.blocked !== undefined ||
      query.deletedByUser !== undefined,
    );
  });
  readonly roleSource: EntitySelectSource = (query) => this.loadRoleOptions(query);
  readonly activeLabels = translatedComputed(() => tenantAdminActiveLabels(this.i18n));
  readonly blockedLabels = translatedComputed(() => tenantAdminBlockedLabels(this.i18n));
  readonly filters = translatedComputed<readonly FilterDefinition[]>(() => {
    return [
      {
        kind: 'entity' as const,
        key: 'roleId',
        label: this.i18n.instant('tenantAdmins.filters.role'),
        source: this.roleSource,
      },
      {
        key: 'isActive',
        label: this.i18n.instant('tenantAdmins.filters.active'),
        options: [
          { label: this.i18n.instant('tenantAdmins.status.active'), value: 1 },
          { label: this.i18n.instant('tenantAdmins.status.inactive'), value: 0 },
        ],
      },
      {
        key: 'blocked',
        label: this.i18n.instant('tenantAdmins.filters.blocked'),
        options: [
          { label: this.i18n.instant('tenantAdmins.status.blocked'), value: 1 },
          { label: this.i18n.instant('tenantAdmins.status.notBlocked'), value: 0 },
        ],
      },
      {
        key: 'deletedByUser',
        label: this.i18n.instant('tenantAdmins.filters.selfDeleted'),
        options: [
          { label: this.i18n.instant('tenantAdmins.status.selfDeleted'), value: 1 },
          { label: this.i18n.instant('tenantAdmins.status.active'), value: 0 },
        ],
      },
    ];
  });
  readonly sortDefinition = translatedComputed<FilterBarSortDefinition>(() => ({
    fieldLabel: this.i18n.instant('tenantAdmins.list.sort.field'),
    directionLabel: this.i18n.instant('tenantAdmins.list.sort.direction'),
    noneLabel: this.i18n.instant('tenantAdmins.list.sort.none'),
    ascendingLabel: this.i18n.instant('tenantAdmins.list.sort.asc'),
    descendingLabel: this.i18n.instant('tenantAdmins.list.sort.desc'),
    options: [
      { value: 'id', label: this.i18n.instant('tenantAdmins.list.sort.id') },
      { value: 'created_at', label: this.i18n.instant('tenantAdmins.list.sort.createdAt') },
      { value: 'updated_at', label: this.i18n.instant('tenantAdmins.list.sort.updatedAt') },
      { value: 'email', label: this.i18n.instant('tenantAdmins.list.columns.email') },
      { value: 'is_active', label: this.i18n.instant('tenantAdmins.list.columns.active') },
    ],
  }));
  readonly columns = translatedComputed(() =>
    tenantAdminColumns(this.i18n, this.activeLabels(), this.blockedLabels()),
  );
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, this.createPermission)
      ? this.i18n.instant('tenantAdmins.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<TenantAdminListItem, TenantAdminFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: TENANT_ADMIN_FILTER_SPEC,
        fetch: (query) => this.adminsApi.list(query as TenantAdminListQuery),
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

  goToCreate(): void {
    void this.router.navigate(['/tenant-admins/new']);
  }

  confirmDeactivate(admin: TenantAdminListItem): void {
    this.actions.confirmDeactivate(admin, { onSuccess: () => { this.access.refresh(); this.list.reload(); } });
  }

  confirmActivate(admin: TenantAdminListItem): void {
    if (this.access.reason('tenant.staff.activate')) return;
    this.actions.confirmActivate(admin, { onSuccess: () => { this.access.refresh(); this.list.reload(); } });
  }

  confirmDelete(admin: TenantAdminListItem): void {
    this.actions.confirmDelete(admin, { onSuccess: () => this.list.reload() });
  }

  private loadRoleOptions(
    query: EntitySelectQuery,
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.rolesApi
      .listAll(query.search)
      .pipe(map((roles) => (roles ? mapRoleCollection(roles, query.per_page) : undefined)));
  }
}

function mapRoleCollection(
  roles: readonly TenantRoleListItem[],
  perPage: number,
): Paginated<DropdownOption> {
  return roleDropdownPage(
    roles.map((role) => ({ id: role.id, name: role.name })),
    perPage,
  );
}

function roleDropdownPage(items: DropdownOption[], perPage: number): Paginated<DropdownOption> {
  const visible = items.slice(0, perPage);
  return {
    items: visible,
    pagination: {
      total: items.length,
      per_page: perPage,
      current_page: 1,
      last_page: Math.max(1, Math.ceil(items.length / perPage)),
      from: visible.length ? 1 : null,
      to: visible.length || null,
    },
  };
}
