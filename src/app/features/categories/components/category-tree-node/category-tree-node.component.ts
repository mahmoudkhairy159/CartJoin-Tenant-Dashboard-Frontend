import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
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
  imports: [RouterLink, TranslatePipe, HasPermissionDirective, StatusChipComponent],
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

  readonly permissions = CATEGORY_PERMISSIONS;
  readonly uid = `category-tree-${CategoryTreeNodeComponent.nextUid++}`;

  readonly children = computed(() => this.node().children ?? []);
  readonly hasChildren = computed(() => this.children().length > 0);
  readonly expanded = computed(() => this.expandedIds().has(this.node().id));

  toggle(): void {
    const next = new Set(this.expandedIds());
    if (next.has(this.node().id)) {
      // Collapsing a parent closes its whole subtree, so reopening does not
      // resurrect a stale deep-open state.
      next.delete(this.node().id);
      removeDescendants(this.node(), next);
    } else {
      next.add(this.node().id);
    }
    this.expandedIdsChange.emit(next);
  }

  onChildExpanded(ids: ReadonlySet<number>): void {
    this.expandedIdsChange.emit(ids);
  }
}

function removeDescendants(node: CategoryTreeNode, ids: Set<number>): void {
  for (const child of node.children ?? []) {
    ids.delete(child.id);
    removeDescendants(child, ids);
  }
}
