import { CmsEditorialControlsComponent } from '../../components/cms-editorial-controls/cms-editorial-controls.component';
import { LifecycleCardComponent } from '@shared/components/lifecycle-card/lifecycle-card.component';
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
import { ContentBlock, ContentBlockTranslation } from '@domain/models/cms.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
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
import { CONTENT_BLOCK_PERMISSIONS } from '../../cms.permissions';
import { ContentBlocksApiService } from '../../services/cms-api.service';
import {
  CMS_OVERVIEW_TAB,
  activeLabels,
  cmsLocaleTabs,
  contentBlockTypeLabels,
  contentBlockTypeVariant,
} from '../cms-views';

/**
 * One reusable content block, read whole.
 *
 * The block's `type` decides how the storefront treats its body, so it is
 * passed straight to `app-content-viewer`: HTML gets the sandboxed preview
 * toggle, plain text and Markdown are shown verbatim as source. The viewer
 * escapes either way — the column is operator-set and nothing guarantees a
 * `TEXT` block is markup-free.
 *
 * `GET /cms/content-blocks/{id}` eager-loads `['translations']`, so the
 * per-locale tabs come from the one request this screen makes.
 */
@Component({
  selector: 'app-content-block-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CmsEditorialControlsComponent,
    LifecycleCardComponent,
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
  templateUrl: './content-block-detail.component.html',
  styleUrl: '../cms-detail.scss',
})
export class ContentBlockDetailComponent {
  private readonly api = inject(ContentBlocksApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly reloadRequest = new Subject<void>();

  readonly uiLocale = inject(LOCALE_ID);

  readonly permissions = CONTENT_BLOCK_PERMISSIONS;
  readonly typeVariant = contentBlockTypeVariant;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<ContentBlock | null>(null);

  private readonly actions = createCmsActions('contentBlocks', {
    destroy: (id) => this.api.destroy(id),
    changeVisibility: (target) => this.api.changeVisibility(target.id, target.revision, target.active),
  });
  readonly togglingId = this.actions.togglingId;

  readonly typeLabels = translatedComputed(() => contentBlockTypeLabels(this.i18n));
  readonly statusLabels = translatedComputed(() => activeLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('cmsPages.emptyValue'));

  readonly tabs = computed(() => [
    CMS_OVERVIEW_TAB,
    ...cmsLocaleTabs(this.record()?.translations, 'contentBlocks.detail.locales.'),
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
    void this.router.navigate(['/cms/content-blocks']);
  }

  editLink(record: ContentBlock): (string | number)[] {
    return ['/cms/content-blocks', record.id, 'edit'];
  }

  field(locale: string, key: keyof ContentBlockTranslation & string): string {
    return translationField(this.record()?.translations, locale, key);
  }

  toggleActive(record: ContentBlock): void {
    if (record.moderation_held_at) return;
    this.actions.toggleActive(
      { id: record.id, label: record.key, active: record.is_active !== 1, revision: record.revision ?? 0 },
      {
        onSuccess: () => this.reload(),
        onError: (error) => this.handleMutationNotFound(error),
      },
    );
  }

  confirmDelete(record: ContentBlock): void {
    this.actions.confirmDelete(
      { id: record.id, label: record.key },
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
