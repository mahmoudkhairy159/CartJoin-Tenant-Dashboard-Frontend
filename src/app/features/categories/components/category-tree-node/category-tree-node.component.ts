import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { DEFAULT_PAGE_SIZE } from '@cartjoin/dashboard-core/pagination';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, finalize, type Subscription } from 'rxjs';
import { Paginated } from '@core/models/paginated.model';
import { PaginatorComponent, PaginatorPageEvent } from '@shared/components/paginator/paginator.component';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { CategoryTreeNode } from '@domain/models/category.model';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { CATEGORY_PERMISSIONS } from '../../categories.permissions';

/**
 * Recursive tree row for `/category/categories/tree`. Composition follows the
 * app's Tagus-derived accordion pattern (chevron + label row, `rotate(90deg)`
 * on open, `padding-inline-start` depth steps so RTL mirrors): each level is
 * this component projected into itself, indented one step per depth. Inactive
 * nodes are dimmed, never hidden — the admin tree deliberately includes them
 * (`CategoryController::tree()` passes `activeOnly: false`).
 *
 * Expansion state lives in the root screen as one `Set<number>` of open node
 * ids; this component only reports toggles upward (`expandedIdsChange`), and
 * each recursion level passes the set straight down.
 */
@Component({
  selector: 'app-category-tree-node',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoadingBlockComponent, RouterLink, TranslatePipe, HasPermissionDirective, StatusChipComponent, PaginatorComponent],
  templateUrl: './category-tree-node.component.html',
  styleUrl: './category-tree-node.component.scss',
})
export class CategoryTreeNodeComponent {
  static nextUid = 0;

  readonly node = input.required<CategoryTreeNode>();
  readonly depth = input(0);
  readonly statusLabels = input.required<Record<0 | 1, string>>();
  /** Every expanded node id in the tree, owned by the root screen. */
  readonly expandedIds = input.required<ReadonlySet<number>>();
  readonly expandedIdsChange = output<ReadonlySet<number>>();

  readonly branchSource = input.required<(
    parentId: number, query: PaginatorPageEvent,
  ) => Observable<Paginated<CategoryTreeNode> | undefined>>();
  private readonly destroyRef = inject(DestroyRef);
  private branchRead?: Subscription;
  private branchQuery: PaginatorPageEvent = { page: 1, per_page: DEFAULT_PAGE_SIZE };
  readonly page = signal<Paginated<CategoryTreeNode> | null>(null);
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly permissions = CATEGORY_PERMISSIONS;
  readonly uid = `category-tree-${CategoryTreeNodeComponent.nextUid++}`;

  readonly children = computed(() => this.page()?.items ?? []);
  readonly hasChildren = computed(() => this.node().children_count > 0);
  readonly expanded = computed(() => this.expandedIds().has(this.node().id));

  constructor() {
    dashboardLanguageChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.branchRead?.unsubscribe();
      if (this.expanded()) {
        this.loadPage(this.branchQuery);
      } else {
        this.page.set(null);
      }
    });
  }

  toggle(): void {
    const next = new Set(this.expandedIds());
    if (next.has(this.node().id)) {
      // Collapsing a parent closes its whole subtree, so reopening does not
      // resurrect a stale deep-open state.
      next.delete(this.node().id);
      for (const child of this.children()) next.delete(child.id);
    } else {
      next.add(this.node().id);
      if (!this.page() && !this.loading()) this.loadPage();
    }
    this.expandedIdsChange.emit(next);
  }

  loadPage(query: PaginatorPageEvent = { page: 1, per_page: DEFAULT_PAGE_SIZE }): void {
    if (this.loading()) return;
    this.branchQuery = query;
    this.loading.set(true);
    this.failed.set(false);
    this.branchRead = this.branchSource()(this.node().id, query)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)))
      .subscribe({
        next: (page) => this.page.set(page ?? null),
        error: () => this.failed.set(true),
      });
  }

  onChildExpanded(ids: ReadonlySet<number>): void {
    this.expandedIdsChange.emit(ids);
  }
}
