import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';
import { DEFAULT_PAGE_SIZE } from '@cartjoin/dashboard-core/pagination';
import { Paginated } from '@core/models/paginated.model';
import { PaginatorComponent, PaginatorPageEvent } from '@shared/components/paginator/paginator.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, catchError, merge, of, startWith, switchMap, tap } from 'rxjs';
import { FormsModule } from '@angular/forms';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { CategoryTreeNode } from '@domain/models/category.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { PageStatus } from '@shared/utils/page-status';
import { CategoryTreeNodeComponent } from '../../components/category-tree-node/category-tree-node.component';
import { CATEGORY_PERMISSIONS } from '../../categories.permissions';
import { CategoriesApiService } from '../../services/categories-api.service';
import { categoryStatusLabels } from '../category-list-view';

/**
 * `/categories/tree` — the tenant-scoped hierarchy view.
 *
 * The tree endpoint takes a **mandatory snake_case `tenant_id`** query
 * parameter and returns a 500 (not a 422) when it is missing or invalid, so
 * this screen renders a tenant gate first and issues **no request** until a
 * tenant is chosen (Constraint 4). A chosen tenant rides the URL as `?tenant=`
 * so a tree view is shareable and survives reload.
 */
@Component({
  selector: 'app-category-tree',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslatePipe,
    ActionButtonComponent,
    CategoryTreeNodeComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    PaginatorComponent,
  ],
  templateUrl: './category-tree.component.html',
  styleUrl: './category-tree.component.scss',
})
export class CategoryTreeComponent {
  private readonly api = inject(CategoriesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reloadRequest = new Subject<void>();

  readonly permissions = CATEGORY_PERMISSIONS;
  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly treePage = signal<Paginated<CategoryTreeNode> | null>(null);
  readonly tree = computed(() => this.treePage()?.items ?? null);
  readonly nodeCount = computed(() => this.treePage()?.pagination.total ?? null);
  private readonly rootQuery = signal<PaginatorPageEvent>({ page: 1, per_page: DEFAULT_PAGE_SIZE });
  /** Node ids currently expanded. */
  readonly expandedIds = signal<ReadonlySet<number>>(new Set());

  readonly statusLabels = translatedComputed(() => categoryStatusLabels(this.i18n));


  constructor() {
    // The tree is the acting store's, so it loads straight away. The
    // platform-admin screen gates on a tenant picker first because a bare
    // request there has no store to scope to; here the token supplies one.
    merge(this.reloadRequest, dashboardLanguageChanges)
      .pipe(
        startWith(undefined),
        switchMap(() => this.load()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  readonly branchSource = (parentId: number, query: PaginatorPageEvent) => {
    return this.api.tree({ ...query, parentId });
  };

  onRootPage(event: PaginatorPageEvent): void {
    this.rootQuery.set(event);
    this.expandedIds.set(new Set());
    this.reload();
  }

  reload(): void {
    this.reloadRequest.next();
  }

  onExpandedIds(ids: ReadonlySet<number>): void {
    this.expandedIds.set(ids);
  }

  collapseAll(): void {
    this.expandedIds.set(new Set());
  }

  backToList(): void {
    void this.router.navigate(['/categories']);
  }

  create(): void {
    void this.router.navigate(['/categories/new']);
  }

  private load() {
    this.status.set('loading');
    return this.api.tree(this.rootQuery()).pipe(
      tap((tree) => {
        this.treePage.set(tree ?? null);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        this.errorMessage.set(error.message || 'errors.generic');
        this.status.set('error');
        return of(undefined);
      }),
    );
  }
}
