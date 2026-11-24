import { LifecycleCardComponent } from '@shared/components/lifecycle-card/lifecycle-card.component';
import { MatMenuModule } from '@angular/material/menu';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { merge, EMPTY, Subject, catchError, finalize, of, startWith, switchMap, tap } from 'rxjs';

import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { FaqCategory, FaqTranslation } from '@domain/models/faq.model';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  DetailHeaderComponent,
  DetailHeaderMenuDirective,
} from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { translationField } from '@shared/utils/translations';
import { createFaqActions } from '../../faq-actions';
import { FAQ_CATEGORY_PERMISSIONS } from '../../faqs.permissions';
import { FaqCategoriesApiService } from '../../services/faqs-api.service';
import { FAQ_OVERVIEW_TAB, faqLocaleDirection, faqLocaleTabs } from '../faq-detail-view';

/**
 * One FAQ category, read whole.
 *
 * A category carries no rich body — only a translated name and a
 * server-derived slug — so there is no `app-content-viewer` here. The screen
 * exists for the same reason the others do: `GET /faq-categories/{id}` is the
 * only route that returns the **full translations bundle**, and the list row
 * shows the current-request-locale name alone.
 *
 * **No related FAQs tab.** `FaqController::index` does whitelist
 * `faqCategoryId`, so the filter half is real — but registering a reusable tab
 * means editing `features/relationships/related-detail-tabs.ts`, which is
 * outside this change. Recorded here rather than shipped as a local, one-off
 * table that would not share the FAQ list's paging, filters and actions.
 */
@Component({
  selector: 'app-faq-category-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LifecycleCardComponent,
    MatMenuModule,
    NgTemplateOutlet,
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailHeaderMenuDirective,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityCardComponent,
    HasPermissionDirective,
    StatusChipComponent,
  ],
  templateUrl: './faq-category-detail.component.html',
  styleUrl: '../faq-detail.scss',
})
export class FaqCategoryDetailComponent {
  private readonly api = inject(FaqCategoriesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly reloadRequest = new Subject<void>();

  readonly permissions = FAQ_CATEGORY_PERMISSIONS;
  readonly direction = faqLocaleDirection;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<FaqCategory | null>(null);

  private readonly actions = createFaqActions('faqCategories', {
    destroy: (id) => this.api.destroy(id),
    setActive: (id, active) => this.api.setActive(id, active),
  });
  readonly togglingId = this.actions.togglingId;

  readonly statusLabels = translatedComputed<Record<string | number, string>>(() => ({
    0: this.i18n.instant('status.inactive'),
    1: this.i18n.instant('status.active'),
  }));
  readonly dash = translatedComputed(() => this.i18n.instant('faqs.emptyValue'));

  readonly tabs = computed(() => [
    FAQ_OVERVIEW_TAB,
    ...faqLocaleTabs(this.record()?.translations, 'faqCategories.form.locales.'),
  ]);

  /**
   * The FAQs filed under this category, through the canonical list.
   *
   * This is the only relationship among the five CMS/FAQ resources with a
   * verified parent filter: `FaqFilter::faqCategoryId` is whitelisted by
   * `Tenant\FaqController::indexFilters()`. The three CMS screens have none,
   * so they deliberately carry no related tab.
   */
  readonly relatedTabs = computed(() => relatedDetailTabs('faq-category', this.record()?.id));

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
    void this.router.navigate(['/faq-categories']);
  }

  editLink(record: FaqCategory): (string | number)[] {
    return ['/faq-categories', record.id, 'edit'];
  }

  field(locale: string, key: keyof FaqTranslation & string): string {
    return translationField(this.record()?.translations, locale, key);
  }

  toggleActive(record: FaqCategory): void {
    this.actions.toggleActive(
      { id: record.id, label: record.name, is_active: record.is_active },
      {
        onSuccess: () => this.reload(),
        onError: (error) => this.handleMutationNotFound(error),
      },
    );
  }

  confirmDelete(record: FaqCategory): void {
    this.actions.confirmDelete(
      { id: record.id, label: record.name },
      {
        onSuccess: () => this.backToList(),
        onError: (error) => this.handleMutationNotFound(error),
      },
    );
  }

  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.status.set('not-found');
      this.record.set(null);
      return true;
    }
    return false;
  }

  private load(id: number) {
    const isRefresh = this.record()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.status.set('loading');
    }

    return this.api.preview(id).pipe(
      tap((record) => {
        if (!record) {
          this.status.set('not-found');
          this.record.set(null);
          return;
        }
        this.record.set(record);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        // 404 means "not found", never a session error.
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
      finalize(() => this.refreshing.set(false)),
    );
  }
}
