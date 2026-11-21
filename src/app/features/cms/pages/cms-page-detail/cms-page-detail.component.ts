import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';
import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { CmsEditorialControlsComponent } from '../../components/cms-editorial-controls/cms-editorial-controls.component';
import { LifecycleCardComponent } from '@shared/components/lifecycle-card/lifecycle-card.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { MatMenuModule } from '@angular/material/menu';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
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
import { CmsPageStatus } from '@domain/enums/cms-page-status';
import { CmsPage, CmsPageTranslation, cmsPageTransitions } from '@domain/models/cms.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { ContentViewerComponent } from '@shared/components/content-viewer/content-viewer.component';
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
import { createCmsActions } from '../../cms-actions';
import { CMS_PAGE_PERMISSIONS } from '../../cms.permissions';
import { CmsPagesApiService } from '../../services/cms-api.service';
import {
  CMS_OVERVIEW_TAB,
  cmsLocaleTabs,
  cmsPageStatusLabels,
  cmsPageStatusVariant,
  localeDirection,
} from '../cms-views';

/**
 * One CMS page, read whole.
 *
 * The list can only show a tag-stripped 120-character excerpt of the body, so
 * this is the first screen on which a page's actual content is legible — and
 * it goes through `app-content-viewer`, which escapes it and renders the
 * preview inside an empty-`sandbox` iframe rather than binding `innerHTML`.
 *
 * `GET /cms/pages/{id}` (`Modules/Cms/routes/tenant-api.php`) eager-loads
 * `['translations', 'media']`, so the per-locale tabs and the read-only media
 * strip are both served by the one request this screen makes.
 *
 * **Publishing is a different permission from editing** (`cms-pages.publish`
 * vs `.update`), and only the moves `CmsPageStatus::allowedTransitions()`
 * permits are offered — the server answers an illegal one with 422. None of
 * the three transitions answers the page, so each success re-reads.
 */
@Component({
  selector: 'app-cms-page-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ImagePreviewComponent,
    AppImageComponent,
    CmsEditorialControlsComponent,
    LifecycleCardComponent,
    RelativeDateComponent,
    MatMenuModule,
    NgTemplateOutlet,
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    ContentViewerComponent,
    DetailHeaderComponent,
    DetailHeaderMenuDirective,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityCardComponent,
    HasPermissionDirective,
    StatusChipComponent,
  ],
  templateUrl: './cms-page-detail.component.html',
  styleUrl: '../cms-detail.scss',
})
export class CmsPageDetailComponent {
  private readonly api = inject(CmsPagesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly confirm = createConfirmAction();
  private readonly reloadRequest = new Subject<void>();

  /** The operator's UI locale — the ambient-locale body card is rendered in it. */
  readonly uiLocale = inject(LOCALE_ID);

  readonly permissions = CMS_PAGE_PERMISSIONS;
  readonly statusVariant = cmsPageStatusVariant;
  readonly direction = localeDirection;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<CmsPage | null>(null);

  private readonly actions = createCmsActions('cmsPages', {
    destroy: (id) => this.api.destroy(id),
  });

  readonly statusLabels = translatedComputed(() => cmsPageStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('cmsPages.emptyValue'));

  /** Overview first, then one tab per locale the payload actually carries. */
  readonly tabs = computed(() => [
    CMS_OVERVIEW_TAB,
    ...cmsLocaleTabs(this.record()?.translations, 'cmsPages.form.locales.'),
  ]);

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
    void this.router.navigate(['/cms/pages']);
  }

  editLink(record: CmsPage): (string | number)[] {
    return ['/cms/pages', record.id, 'edit'];
  }

  /** One stored translation field; `''` when that locale has no row. */
  field(locale: string, key: keyof CmsPageTranslation & string): string {
    return translationField(this.record()?.translations, locale, key);
  }

  canPublish(record: CmsPage): boolean {
    return !record.moderation_held_at && (cmsPageTransitions(record.status).includes(CmsPageStatus.PUBLISHED) || !!record.has_unpublished_changes && record.status === CmsPageStatus.PUBLISHED);
  }

  canArchive(record: CmsPage): boolean {
    return cmsPageTransitions(record.status).includes(CmsPageStatus.ARCHIVED);
  }

  canRestore(record: CmsPage): boolean {
    return !record.moderation_held_at && cmsPageTransitions(record.status).includes(CmsPageStatus.DRAFT);
  }

  publish(record: CmsPage): void {
    this.runTransition(record, 'publish', () => this.api.publish(record.id, {}, record.revision));
  }

  archive(record: CmsPage): void {
    this.runTransition(record, 'archive', () => this.api.archive(record.id));
  }

  /** Archived → draft. Only the generic status route can make this move. */
  restoreToDraft(record: CmsPage): void {
    this.runTransition(record, 'restore', () =>
      this.api.transitionStatus(record.id, { status: CmsPageStatus.DRAFT }),
    );
  }

  confirmDelete(record: CmsPage): void {
    this.actions.confirmDelete(
      { id: record.id, label: record.title ?? record.slug },
      {
        onSuccess: () => this.backToList(),
        onError: (error) => this.handleMutationNotFound(error),
      },
    );
  }

  private runTransition(
    record: CmsPage,
    action: 'publish' | 'archive' | 'restore',
    request: () => ReturnType<CmsPagesApiService['publish']>,
  ): void {
    this.confirm.run(
      {
        title: `cmsPages.${action}.title`,
        body: `cmsPages.${action}.prompt`,
        bodyParams: { name: record.title ?? record.slug ?? `#${record.id}` },
        confirmLabel: `cmsPages.${action}.confirm`,
        // Archiving takes live content down, which is the destructive one.
        destructive: action === 'archive',
      },
      request,
      {
        success: `cmsPages.${action}.success`,
        // The transition answers a message, not the page, so this re-reads.
        onSuccess: () => this.reload(),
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

    return this.api.show(id).pipe(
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
        // 404 means "not found" — another store's page is indistinguishable
        // from a missing one, and neither is a session error.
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
