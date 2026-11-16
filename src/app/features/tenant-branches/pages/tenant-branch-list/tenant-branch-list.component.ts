import { RowActionComponent } from '@shared/components/row-action/row-action.component';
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
import { MatDialog } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { TenantBranchListItem } from '@domain/models/tenant-branch.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableComponent,
  DataTableColumn,
  DataTableSort,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { ExportButtonApi } from '@shared/components/export-button/export-button.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import {
  ImportDialogComponent,
  ImportDialogData,
} from '@shared/components/import-dialog/import-dialog.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';
import { ListPageController } from '@shared/utils/list-page';
import { validateTenantBranchImportFile } from '@shared/validators/tenant.validators';
import { TENANT_BRANCH_PERMISSIONS } from '../../tenant-branches.permissions';
import {
  TENANT_BRANCH_FILTER_SPEC,
  TENANT_BRANCH_PAGE_SIZE_OPTIONS,
  TENANT_BRANCH_SORTABLE_COLUMNS,
  TenantBranchFilters,
} from '../../models/tenant-branch-filters.model';
import { createTenantBranchActions } from '../../tenant-branch-actions';
import { buildTenantBranchColumns } from './tenant-branch-list-view';
import { TenantBranchesApiService } from '../../services/tenant-branches-api.service';
import { exportButtonApi, importDialogApi } from '@shared/utils/crud-adapters';

@Component({
  selector: 'app-tenant-branch-list',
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
    HasPermissionDirective,
    DataTableComponent,
    DataTableCellDirective,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    UserInfoComponent,
  ],
  templateUrl: './tenant-branch-list.component.html',
  styleUrl: './tenant-branch-list.component.scss',
})
export class TenantBranchListComponent implements OnInit {
  private readonly branchesApi = inject(TenantBranchesApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly actions = createTenantBranchActions(this.branchesApi);

  private list!: ListPageController<TenantBranchListItem, TenantBranchFilters>;

  readonly branchesShowPermission = TENANT_BRANCH_PERMISSIONS.show;
  readonly branchesCreatePermission = TENANT_BRANCH_PERMISSIONS.create;
  readonly branchesUpdatePermission = TENANT_BRANCH_PERMISSIONS.update;
  readonly branchesDestroyPermission = TENANT_BRANCH_PERMISSIONS.destroy;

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
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }
  get sortState() {
    return this.list.sortState;
  }
  readonly sortableColumns = TENANT_BRANCH_SORTABLE_COLUMNS;
  readonly pageSizeOptions = TENANT_BRANCH_PAGE_SIZE_OPTIONS;
  /** Search is the only narrowing control the branch index honours. */
  readonly isFiltered = computed(() => Boolean(this.query().search));
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, this.branchesCreatePermission)
      ? this.i18n.instant('tenantBranches.actions.create')
      : null,
  );
  readonly columns = translatedComputed<readonly DataTableColumn<TenantBranchListItem>[]>(() =>
    buildTenantBranchColumns(this.i18n),
  );
  readonly dash = translatedComputed(() => this.i18n.instant('tenantBranches.detail.emptyValue'));

  ngOnInit(): void {
    this.list = new ListPageController<TenantBranchListItem, TenantBranchFilters>(
      {
        fetch: (query) => this.branchesApi.list(query),
        filters: TENANT_BRANCH_FILTER_SPEC,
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

  goToCreate(): void {
    void this.router.navigate(['/tenant-branches/new']);
  }

  retry(): void {
    this.list.retry();
  }

  confirmDelete(branch: TenantBranchListItem): void {
    this.actions.confirmDelete(branch, { onSuccess: () => this.list.reload() });
  }
}
