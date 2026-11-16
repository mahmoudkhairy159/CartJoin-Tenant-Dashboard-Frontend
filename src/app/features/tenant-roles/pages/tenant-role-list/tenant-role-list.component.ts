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
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { TenantRoleListItem } from '@domain/models/tenant-role.model';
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
  FilterBarSortDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import {
  TENANT_ROLE_PAGE_SIZE_OPTIONS,
  TENANT_ROLE_SORTABLE_COLUMNS,
  TenantRoleFilters,
  TenantRoleListQuery,
} from '../../models/tenant-role-filters.model';
import { TenantRolesApiService } from '../../services/tenant-roles-api.service';
import { TENANT_ROLE_PERMISSIONS } from '../../tenant-roles.permissions';
import { tenantRoleColumns } from './tenant-role-list-view';

/**
 * The store's staff roles.
 *
 * Simpler than the platform-admin equivalent in one structural way: there is no
 * tenant to pick. That surface cannot list roles at all until an operator
 * chooses a tenant, so it carries a tenant filter, a scoped-embed mode, and an
 * empty result whenever neither is set. Here the acting store is implicit, so
 * the list always has something to show and the only control is search.
 */
@Component({
  selector: 'app-tenant-role-list',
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
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './tenant-role-list.component.html',
  styleUrl: './tenant-role-list.component.scss',
})
export class TenantRoleListComponent implements OnInit {
  private readonly rolesApi = inject(TenantRolesApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly confirm = createConfirmAction();

  private list!: ListPageController<TenantRoleListItem, TenantRoleFilters>;

  readonly showPermission = TENANT_ROLE_PERMISSIONS.show;
  readonly createPermission = TENANT_ROLE_PERMISSIONS.create;
  readonly updatePermission = TENANT_ROLE_PERMISSIONS.update;
  readonly destroyPermission = TENANT_ROLE_PERMISSIONS.destroy;
  readonly sortableColumns = TENANT_ROLE_SORTABLE_COLUMNS;
  readonly pageSizeOptions = TENANT_ROLE_PAGE_SIZE_OPTIONS;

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

  /** Search is the only narrowing control, so it alone decides the empty copy. */
  readonly isFiltered = computed(() => Boolean(this.query().search));

  readonly sortDefinition = translatedComputed<FilterBarSortDefinition>(() => ({
    fieldLabel: this.i18n.instant('tenantRoles.list.sort.field'),
    directionLabel: this.i18n.instant('tenantRoles.list.sort.direction'),
    noneLabel: this.i18n.instant('tenantRoles.list.sort.none'),
    ascendingLabel: this.i18n.instant('tenantRoles.list.sort.asc'),
    descendingLabel: this.i18n.instant('tenantRoles.list.sort.desc'),
    options: [
      { value: 'id', label: this.i18n.instant('tenantRoles.list.sort.id') },
      { value: 'created_at', label: this.i18n.instant('tenantRoles.list.sort.createdAt') },
      { value: 'updated_at', label: this.i18n.instant('tenantRoles.list.sort.updatedAt') },
    ],
  }));

  readonly columns = translatedComputed(() => tenantRoleColumns(this.i18n));

  readonly permissionTypeLabels = translatedComputed<Readonly<Record<number, string>>>(() => ({
    [TenantRolePermissionType.ALL]: this.i18n.instant('tenantRoles.form.permissionType.all'),
    [TenantRolePermissionType.CUSTOM]: this.i18n.instant('tenantRoles.form.permissionType.custom'),
  }));

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, this.createPermission)
      ? this.i18n.instant('tenantRoles.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<TenantRoleListItem, TenantRoleFilters>(
      {
        filters: {},
        fetch: (query) => this.rolesApi.list(query as TenantRoleListQuery),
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
    void this.router.navigate(['/tenant-roles/new']);
  }

  /**
   * Deleting a role that still has staff assigned is the mistake worth guarding,
   * so the prompt names the count when the list carried one.
   */
  confirmDelete(role: TenantRoleListItem): void {
    const hasCount = role.admins_count !== undefined;
    this.confirm.run(
      {
        title: 'tenantRoles.delete.title',
        body: hasCount ? 'tenantRoles.delete.prompt' : 'tenantRoles.delete.promptWithoutCount',
        bodyParams: hasCount ? { name: role.name, count: role.admins_count } : { name: role.name },
        confirmLabel: 'tenantRoles.actions.delete',
        destructive: true,
      },
      () => this.rolesApi.destroy(role.id),
      { success: 'tenantRoles.delete.success', onSuccess: () => this.list.reload() },
    );
  }
}
