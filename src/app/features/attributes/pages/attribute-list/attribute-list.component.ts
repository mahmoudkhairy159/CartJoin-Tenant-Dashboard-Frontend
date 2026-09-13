import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  Signal,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { AttributeTypeLabels } from '@domain/enums/attribute-type';
import { Attribute } from '@domain/models/attribute.model';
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
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { ListPageController } from '@shared/utils/list-page';
import {
  FilterSpec,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';
import { ATTRIBUTE_PERMISSIONS } from '../../../products/products.permissions';
import {
  ATTRIBUTE_SORTABLE_COLUMNS,
  AttributeListQuery,
  AttributesApiService,
} from '../../services/attributes-api.service';

interface AttributeFilters {
  attributeGroupId: number;
  isFilterable: 0 | 1;
  isRequired: 0 | 1;
}

const ATTRIBUTE_FILTER_SPEC: FilterSpec<AttributeFilters> = {
  attributeGroupId: positiveIntegerQueryValue,
  isFilterable: zeroOrOneQueryValue,
  isRequired: zeroOrOneQueryValue,
};

/**
 * The store's attribute vocabulary.
 *
 * Values are shown **inline on their attribute** rather than as a list of their
 * own. A value is meaningless apart from its attribute — "Red" says nothing
 * without "Colour" — and the backend's own resource embeds them, so a separate
 * screen would be a second page to reach the same rows.
 *
 * Every action here is gated on the one key `catalog.attributes.manage`, reads
 * included: the backend applies it to all three controllers and every verb.
 */
@Component({
  selector: 'app-attribute-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatButtonModule,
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
  ],
  templateUrl: './attribute-list.component.html',
  styleUrl: './attribute-list.component.scss',
})
export class AttributeListComponent implements OnInit {
  private readonly api = inject(AttributesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly confirm = createConfirmAction();

  private list!: ListPageController<Attribute, AttributeFilters>;

  readonly managePermission = ATTRIBUTE_PERMISSIONS.manage;

  /** Which attributes have their values expanded. */
  readonly expandedIds = signal<ReadonlySet<number>>(new Set());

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

  readonly sortableColumns = ATTRIBUTE_SORTABLE_COLUMNS;

  readonly isFiltered = computed(() => {
    const query = this.query();
    return Boolean(
      query.search ||
      query.attributeGroupId !== undefined ||
      query.isFilterable !== undefined ||
      query.isRequired !== undefined,
    );
  });

  readonly typeLabels = translatedComputed<Readonly<Record<number, string>>>(() => {
    const entries = Object.entries(AttributeTypeLabels).map(([value, fallback]) => [
      Number(value),
      this.i18n.instant(`attributes.types.${value}`) || fallback,
    ]);
    return Object.fromEntries(entries) as Readonly<Record<number, string>>;
  });

  readonly columns = translatedComputed(() => [
    { key: 'name', header: this.i18n.instant('attributes.columns.name') },
    { key: 'type', header: this.i18n.instant('attributes.columns.type') },
    { key: 'group', header: this.i18n.instant('attributes.columns.group') },
    { key: 'values', header: this.i18n.instant('attributes.columns.values') },
    { key: 'flags', header: this.i18n.instant('attributes.columns.flags') },
    { key: 'actions', header: this.i18n.instant('table.columns.actions'), align: 'end' as const },
  ]);

  readonly filters = translatedComputed<readonly FilterDefinition[]>(() => [
    {
      kind: 'entity',
      key: 'attributeGroupId',
      label: this.i18n.instant('attributes.filters.group'),
      source: (query) =>
        this.api.listGroups({ search: query.search, per_page: query.per_page }) as never,
    },
    {
      key: 'isFilterable',
      label: this.i18n.instant('attributes.filters.filterable'),
      options: [
        { label: this.i18n.instant('attributes.flags.filterable'), value: 1 },
        { label: this.i18n.instant('attributes.flags.notFilterable'), value: 0 },
      ],
    },
    {
      key: 'isRequired',
      label: this.i18n.instant('attributes.filters.required'),
      options: [
        { label: this.i18n.instant('attributes.flags.required'), value: 1 },
        { label: this.i18n.instant('attributes.flags.optional'), value: 0 },
      ],
    },
  ]);

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, this.managePermission)
      ? this.i18n.instant('attributes.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<Attribute, AttributeFilters>(
      {
        filters: ATTRIBUTE_FILTER_SPEC,
        fetch: (query) => this.api.listAttributes(query as AttributeListQuery),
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

  isExpanded(attribute: Attribute): boolean {
    return this.expandedIds().has(attribute.id);
  }

  toggleValues(attribute: Attribute): void {
    this.expandedIds.update((current) => {
      const next = new Set(current);
      if (next.has(attribute.id)) {
        next.delete(attribute.id);
      } else {
        next.add(attribute.id);
      }
      return next;
    });
  }

  valueSummary(attribute: Attribute): string {
    const count = attribute.values?.length ?? 0;
    return count === 0
      ? this.i18n.instant('attributes.noValues')
      : this.i18n.instant('attributes.valueCount', { count });
  }

  create(): void {
    void this.router.navigate(['/attributes/new']);
  }

  edit(attribute: Attribute): void {
    void this.router.navigate(['/attributes', attribute.id, 'edit']);
  }

  /**
   * Deleting an attribute takes its values with it, and any variant defined by
   * one of those values loses its meaning — so the prompt says what is at stake
   * rather than asking a bare "are you sure".
   */
  confirmDelete(attribute: Attribute): void {
    const count = attribute.values?.length ?? 0;
    this.confirm.run(
      {
        title: 'attributes.delete.title',
        body: count > 0 ? 'attributes.delete.promptWithValues' : 'attributes.delete.prompt',
        bodyParams: { name: attribute.name ?? `#${attribute.id}`, count },
        confirmLabel: 'attributes.actions.delete',
        destructive: true,
      },
      () => this.api.destroyAttribute(attribute.id),
      { success: 'attributes.delete.success', onSuccess: () => this.list.reload() },
    );
  }
}
