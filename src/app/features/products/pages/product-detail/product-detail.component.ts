import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';
import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { LifecycleCardComponent } from '@shared/components/lifecycle-card/lifecycle-card.component';
import { MatMenuModule } from '@angular/material/menu';
import { CATEGORY_PERMISSIONS } from '@features/categories/categories.permissions';
import { RelatedIdsTableComponent } from '@shared/components/related-ids-table/related-ids-table.component';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { merge, EMPTY, Observable, Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Product } from '@domain/models/product.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  DetailHeaderComponent,
  DetailHeaderMenuDirective,
} from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { translationField } from '@shared/utils/translations';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import { ProductStatus } from '@domain/enums/product-status';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { ProductImagesTabComponent } from './tabs/product-images-tab/product-images-tab.component';
import { ProductReviewComponent } from './product-review/product-review.component';
import { ProductReviewDraftStore } from '../../services/product-review-draft.store';
import { ProductVariantsTabComponent } from './tabs/product-variants-tab/product-variants-tab.component';
import { PRODUCT_PERMISSIONS } from '../../products.permissions';
import { ProductsApiService } from '../../services/products-api.service';
import { productStatusLabels, productTypeLabels } from '../product-list-view';

@Component({
  selector: 'app-product-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ImagePreviewComponent,
    AppImageComponent,
    LifecycleCardComponent,
    MatMenuModule,
    RelatedIdsTableComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    EntityLinkComponent,
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailHeaderMenuDirective,
    DetailPageComponent,
    EntityCardComponent,
    HasPermissionDirective,
    LocalDateTimePipe,
    StatusChipComponent,
    ProductVariantsTabComponent,
    ProductImagesTabComponent,
    ProductReviewComponent,
  ],
  templateUrl: './product-detail.component.html',
  providers: [ProductReviewDraftStore],
  styleUrl: './product-detail.component.scss',
})
export class ProductDetailComponent {
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'publication-review',
      labelKey: 'productReview.title',
      icon: 'ri-file-list-3-line',
      permission: PRODUCT_PERMISSIONS.show,
    },
    // Variants and images are gated on the product's own show key: the backend
    // applies `catalog.products.show` to the variants index and loads images
    // with the product itself, so neither has a key of its own.
    {
      id: 'variants',
      labelKey: 'products.variants.title',
      icon: 'ri-shapes-line',
      permission: PRODUCT_PERMISSIONS.show,
    },
    {
      id: 'images',
      labelKey: 'products.images.title',
      icon: 'ri-image-line',
      permission: PRODUCT_PERMISSIONS.show,
    },
    {
      id: 'categories',
      labelKey: 'nav.categories',
      icon: 'ri-node-tree',
      permission: CATEGORY_PERMISSIONS.show,
    },
  ];
  private readonly api = inject(ProductsApiService);
  private readonly reviewDraft = inject(ProductReviewDraftStore);

  hasUnsavedChanges(): boolean {
    return this.reviewDraft.hasDraft();
  }

  @HostListener('window:beforeunload', ['$event'])
  protectPendingReview(event: BeforeUnloadEvent): void {
    if (!this.hasUnsavedChanges()) return;
    event.preventDefault();
    event.returnValue = '';
  }
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly reloadRequest = new Subject<void>();
  private readonly confirm = createConfirmAction();

  readonly permissions = PRODUCT_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<Product | null>(null);
  /** Orders / inventory / reviews scoped to this product (registry-verified filters). */
  readonly relatedTabs = computed(() => relatedDetailTabs('product', this.record()?.id));
  readonly statusLabels = translatedComputed(() => productStatusLabels(this.i18n));
  readonly typeLabels = translatedComputed(() => productTypeLabels(this.i18n));

  /** The variants table's own active/inactive chip, not the product status. */
  readonly activeLabels = translatedComputed<Readonly<Record<number, string>>>(() => ({
    0: this.i18n.instant('status.inactive'),
    1: this.i18n.instant('status.active'),
  }));

  readonly publishing = signal(false);

  /**
   * Whether the product is live.
   *
   * `publish()` sets the status to ACTIVE and `unpublish()` moves it away, so
   * the live state is exactly "status is ACTIVE" — `published_at` is a separate
   * schedule field and may be set on a product that is not currently active.
   */
  isPublished(product: Product): boolean {
    return product.status === ProductStatus.ACTIVE;
  }

  confirmPublish(product: Product): void {
    void this.router.navigate(['/products', product.id], {
      queryParams: { tab: 'publication-review' },
    });
  }

  confirmUnpublish(product: Product): void {
    this.runLifecycle(
      {
        title: 'products.unpublish.title',
        body: 'products.unpublish.prompt',
        bodyParams: { name: product.name ?? `#${product.id}` },
        confirmLabel: 'products.actions.unpublish',
        destructive: true,
      },
      () => this.api.unpublish(product.id),
      'products.unpublish.success',
    );
  }

  private runLifecycle(
    prompt: Parameters<ReturnType<typeof createConfirmAction>['run']>[0],
    action: () => Observable<unknown>,
    success: string,
  ): void {
    this.publishing.set(true);
    this.confirm.run(prompt, action, {
      success,
      onSuccess: () => {
        this.publishing.set(false);
        this.reload();
      },
      onError: () => {
        this.publishing.set(false);
        return false;
      },
    });
  }

  constructor() {
    const destroyRef = inject(DestroyRef);

    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const id = numericRouteId(params.get('id'));
          if (id === null) {
            this.status.set('not-found');
            this.refreshing.set(false);
            this.record.set(null);
            return EMPTY;
          }

          return merge(this.reloadRequest, dashboardLanguageChanges).pipe(
            startWith(undefined),
            switchMap(() => this.load(id)),
          );
        }),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe();
  }

  reload(): void {
    this.reloadRequest.next();
  }

  backToList(): void {
    void this.router.navigate(['/products']);
  }

  editLink(record: Product): (string | number)[] {
    return ['/products', record.id, 'edit'];
  }

  translation(
    record: Product,
    locale: 'en' | 'ar',
    field: 'name' | 'slug' | 'description',
  ): string {
    return translationField(record.translations, locale, field) || '—';
  }

  private load(id: number) {
    const isRefresh = this.record()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.status.set('loading');
    }

    return this.api.show(id).pipe(
      tap((record) => {
        if (!record) {
          this.status.set('not-found');
          this.record.set(null);
          this.refreshing.set(false);
          return;
        }
        this.record.set(record);
        this.status.set('ready');
        this.refreshing.set(false);
      }),
      catchError((error: ApiError) => {
        this.refreshing.set(false);
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.record.set(null);
          return of(undefined);
        }
        this.errorMessage.set(error.message || 'errors.generic');
        if (!isRefresh) {
          this.status.set('error');
        }
        return of(undefined);
      }),
    );
  }
}
