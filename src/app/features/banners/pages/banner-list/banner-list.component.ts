import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
import { ToastService } from '@core/notifications/toast.service';
import { Banner } from '@domain/models/banner.model';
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
  FilterBarComponent,
  FilterBarQuery,
  FilterBarSort,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { createBannerActions } from '../../banner-actions';
import { BANNER_PERMISSIONS } from '../../banners.permissions';
import {
  BANNER_FILTER_SPEC,
  BANNER_SORTABLE_COLUMNS,
  BannerFilters,
  BannerListQuery,
} from '../../models/banner-filters.model';
import { BannersApiService } from '../../services/banners-api.service';
import {
  bannerColumns,
  bannerTitle,
  bannerFilters,
  bannerPlacementLabels,
  bannerSortDefinition,
  bannerStatusLabels,
} from '../banner-list-view';
import { MediaCellComponent } from '@shared/components/media-cell/media-cell.component';

@Component({
  selector: 'app-banner-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MediaCellComponent,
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
  templateUrl: './banner-list.component.html',
  styleUrl: './banner-list.component.scss',
})
export class BannerListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(BannersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);

  readonly permissionsMap = BANNER_PERMISSIONS;
  private readonly actions = createBannerActions({
    destroy: (id) => this.api.destroy(id),
    toggleActive: (id) => this.api.toggleActive(id),
  });

  private list!: ListPageController<Banner, BannerFilters>;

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
  get isFiltered() {
    return this.list.isFiltered;
  }

  readonly togglingId = this.actions.togglingId;
  readonly canPublish = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, 'storefront.settings.manage'),
  );
  readonly titleFor = (row: Banner) => bannerTitle(row, this.i18n.language());
  readonly statusLabels = translatedComputed(() => bannerStatusLabels(this.i18n));
  readonly placementLabels = translatedComputed(() => bannerPlacementLabels(this.i18n));
  readonly sortDefinition = translatedComputed(() => bannerSortDefinition(this.i18n));
  readonly columns = translatedComputed(() => bannerColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => bannerFilters(this.i18n));
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, BANNER_PERMISSIONS.create)
      ? this.i18n.instant('banners.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<Banner, BannerFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query) => this.api.listRecords(query),
        filters: BANNER_FILTER_SPEC,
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

  applySort(sort: DataTableSort | FilterBarSort | null): void {
    this.list.applySort(sort);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  create(): void {
    void this.router.navigate(['/banners/new']);
  }

  detailLink(row: Banner): (string | number)[] {
    return ['/banners', row.id];
  }

  editLink(row: Banner): (string | number)[] {
    return ['/banners', row.id, 'edit'];
  }

  placementLabel(row: Banner): string {
    return this.placementLabels()[row.placement];
  }

  confirmDelete(row: Banner): void {
    this.actions.confirmDelete(row, {
      onSuccess: () => this.list.reload(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  toggleActive(row: Banner): void {
    this.actions.toggleActive(row, {
      onSuccess: () => this.list.reload(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  readonly sortableColumns = BANNER_SORTABLE_COLUMNS;

  private handleMutationNotFound(error: { statusCode: number }): boolean {
    if (error.statusCode === 404) {
      this.toast.info('banners.delete.notFound');
      this.list.reload();
      return true;
    }
    return false;
  }
}
