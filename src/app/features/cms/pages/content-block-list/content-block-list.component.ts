import { CmsPlacementEditorComponent } from '../../components/cms-placement-editor/cms-placement-editor.component';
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
import { ContentBlockTypeValues } from '@domain/enums/content-block-type';
import { ContentBlock } from '@domain/models/cms.model';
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
  CONTENT_BLOCK_FILTER_SPEC,
  CONTENT_BLOCK_SORTABLE_COLUMNS,
  ContentBlockFilters,
} from '../../models/cms-filters.model';
import { CONTENT_BLOCK_PERMISSIONS } from '../../cms.permissions';
import { ContentBlocksApiService } from '../../services/cms-api.service';
import {
  activeLabels,
  contentBlockTypeLabels,
  contentBlockTypeVariant,
  contentExcerpt,
} from '../cms-views';

/**
 * The store's reusable content blocks — the snippets a storefront pulls by key.
 *
 * The **key is the identity**: a storefront template asks for `footer_text`,
 * so renaming one silently empties wherever it was used. The list leads with it
 * rather than with the content, and the editor warns before a rename.
 *
 * The listed `content` is the **current locale's** value only; the edit form
 * carries the whole translations bundle.
 */
@Component({
  selector: 'app-content-block-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CmsPlacementEditorComponent,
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
  templateUrl: './content-block-list.component.html',
  styleUrl: './content-block-list.component.scss',
})
export class ContentBlockListComponent implements OnInit {
  private readonly api = inject(ContentBlocksApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);

  private readonly actions = createCmsActions('contentBlocks', {
    destroy: (id) => this.api.destroy(id),
    changeVisibility: (target) =>
      this.api.changeVisibility(target.id, target.revision, target.active),
  });

  readonly permissions = CONTENT_BLOCK_PERMISSIONS;
  readonly pageSizeOptions = CMS_PAGE_SIZE_OPTIONS;
  readonly togglingId = this.actions.togglingId;
  readonly typeVariant = contentBlockTypeVariant;

  private list!: ListPageController<ContentBlock, ContentBlockFilters>;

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

  readonly sortableColumns = CONTENT_BLOCK_SORTABLE_COLUMNS;

  readonly typeLabels = translatedComputed(() => contentBlockTypeLabels(this.i18n));
  readonly statusLabels = translatedComputed(() => activeLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('cmsPages.emptyValue'));
  readonly excerpt = (content: string | null | undefined) => contentExcerpt(content, this.dash());
  readonly hasRowActions = computed(() => {
    const role = this.session.tenantAdmin()?.role;
    return [this.permissions.update, this.permissions.destroy].some((key) =>
      this.permissionService.has(role, key),
    );
  });

  readonly columns = translatedComputed<readonly DataTableColumn<ContentBlock>[]>(() => {
    const dash = this.i18n.instant('cmsPages.emptyValue');

    return [
      {
        // The headline cell is the record link: `:id` is guarded by `show`,
        // the same key this list already needs, so it never dead-ends.
        reference: (row) => ({ type: 'content-block' as const, id: row.id }),
        key: 'key',
        header: this.i18n.instant('contentBlocks.columns.key'),
      },
      { key: 'type', header: this.i18n.instant('contentBlocks.columns.type') },
      {
        // A block may hold HTML or Markdown; the cell shows stripped text.
        key: 'content',
        header: this.i18n.instant('contentBlocks.columns.content'),
        cell: (row) => contentExcerpt(row.content, dash),
      },
      { key: 'is_active', header: this.i18n.instant('contentBlocks.columns.status') },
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

  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() => {
    const labels = contentBlockTypeLabels(this.i18n);

    return [
      {
        key: 'type',
        label: this.i18n.instant('contentBlocks.filters.type'),
        options: ContentBlockTypeValues.map((value) => ({
          label: labels[value] ?? String(value),
          value,
        })),
      },
      {
        key: 'isActive',
        label: this.i18n.instant('contentBlocks.filters.status'),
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
        label: this.i18n.instant('contentBlocks.filters.dateRange'),
      },
    ];
  });

  readonly emptyActionLabel = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role, this.permissions.create)
      ? this.i18n.instant('contentBlocks.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<ContentBlock, ContentBlockFilters>(
      {
        filters: CONTENT_BLOCK_FILTER_SPEC,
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
    void this.router.navigate(['/cms/content-blocks/new']);
  }

  editLink(row: ContentBlock): (string | number)[] {
    return ['/cms/content-blocks', row.id, 'edit'];
  }

  confirmDelete(row: ContentBlock): void {
    this.actions.confirmDelete(
      { id: row.id, label: row.key },
      { onSuccess: () => this.list.retry() },
    );
  }

  toggleActive(row: ContentBlock): void {
    if (row.moderation_held_at) return;
    this.actions.toggleActive(
      { id: row.id, label: row.key, active: row.is_active !== 1, revision: row.revision ?? 0 },
      { onSuccess: () => this.list.retry() },
    );
  }
}
