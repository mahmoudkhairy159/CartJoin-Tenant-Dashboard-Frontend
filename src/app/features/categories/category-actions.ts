import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Category } from '@domain/models/category.model';
import { ConfirmDialogData } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';

export interface CategoryActionTarget {
  id: number;
  name: string | null;
  is_active: 0 | 1;
}

export interface CategoryMutations {
  destroy(id: number): Observable<unknown>;
  toggleActive(id: number): Observable<unknown>;
}

export interface CategoryActionOutcome {
  onSuccess: () => void;
  onError?: (error: ApiError) => boolean | void;
}

/**
 * Shared confirm/toggle behaviour for the category list and detail screens.
 *
 * Delete warns about orphaned children: `parent_id` has no FK constraint, so
 * deleting a parent leaves children pointing at a missing id
 * (`create_categories_table.php:14` declares a bare `unsignedBigInteger`).
 * `toggle-is-active` is PATCH and NOT idempotent — it writes
 * `!is_active`, so a double-submit flips back; the in-flight guard prevents
 * that and copy must never imply children are affected.
 */
export function createCategoryActions(api: CategoryMutations) {
  const confirm = createConfirmAction();
  const toast = inject(ToastService);
  const destroyRef = inject(DestroyRef);
  const togglingId = signal<number | null>(null);

  return {
    togglingId: togglingId.asReadonly(),

    confirmDelete(target: CategoryActionTarget, outcome: CategoryActionOutcome): void {
      const data: ConfirmDialogData = {
        title: 'categories.delete.title',
        body: 'categories.delete.prompt',
        bodyParams: { name: target.name ?? `#${target.id}` },
        confirmLabel: 'categories.actions.delete',
        destructive: true,
      };

      confirm.run(data, () => api.destroy(target.id), {
        success: 'categories.delete.success',
        onSuccess: outcome.onSuccess,
        onError: outcome.onError,
      });
    },

    toggleActive(target: CategoryActionTarget, outcome: CategoryActionOutcome): void {
      if (togglingId() !== null) {
        return;
      }

      togglingId.set(target.id);
      api
        .toggleActive(target.id)
        .pipe(takeUntilDestroyed(destroyRef))
        .subscribe({
          next: () => {
            togglingId.set(null);
            toast.success('categories.toggle.success');
            outcome.onSuccess();
          },
          error: (error: ApiError) => {
            togglingId.set(null);
            if (outcome.onError?.(error) === true) {
              return;
            }
            toast.error(error.message);
          },
        });
    },
  };
}

/**
 * Depth of the deepest node in a tree — the tree includes inactive categories
 * at every level (`activeOnly: false` on the admin surface), so the count is
 * complete. Used for the client-side 5-level nesting pre-check: the backend
 * enforces the cap in the service and surfaces a violation as a **500** with a
 * flat `errors[]` array, not a mappable 422.
 */
export const CATEGORY_MAX_DEPTH = 5;

export function categoryTreeDepth(nodes: readonly TreeNodeLike[]): number {
  let max = 0;
  for (const node of nodes) {
    max = Math.max(max, 1 + categoryTreeDepth(node.children ?? []));
  }
  return max;
}

/** Ids of `id` plus its whole descendant subtree. */
export function categorySubtreeIds(nodes: readonly TreeNodeLike[], id: number): Set<number> {
  const ids = new Set<number>();
  collectSubtree(nodes, id, ids, false);
  return ids;
}

/**
 * Depth a category would sit at if parented under `parentId` — 1 for a root.
 * Returns `null` when the parent is not in the tree (e.g. another tenant's).
 */
export function categoryDepthUnderParent(
  nodes: readonly TreeNodeLike[],
  parentId: number,
): number | null {
  const parentDepth = findDepth(nodes, parentId, 1);
  return parentDepth === null ? null : parentDepth + 1;
}

interface TreeNodeLike {
  id: number;
  children?: readonly TreeNodeLike[];
}

function collectSubtree(
  nodes: readonly TreeNodeLike[],
  id: number,
  ids: Set<number>,
  inside: boolean,
): void {
  for (const node of nodes) {
    const isTarget = node.id === id;
    if (isTarget || inside) {
      ids.add(node.id);
    }
    collectSubtree(node.children ?? [], id, ids, isTarget || inside);
  }
}

function findDepth(nodes: readonly TreeNodeLike[], id: number, depth: number): number | null {
  for (const node of nodes) {
    if (node.id === id) {
      return depth;
    }
    const child = findDepth(node.children ?? [], id, depth + 1);
    if (child !== null) {
      return child;
    }
  }
  return null;
}
