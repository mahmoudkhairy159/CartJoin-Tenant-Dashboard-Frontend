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
import { Faq, FaqTranslation } from '@domain/models/faq.model';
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
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { translationField } from '@shared/utils/translations';
import { createFaqActions } from '../../faq-actions';
import { FAQ_PERMISSIONS } from '../../faqs.permissions';
import { FaqsApiService } from '../../services/faqs-api.service';
import { FAQ_OVERVIEW_TAB, faqLocaleDirection, faqLocaleTabs } from '../faq-detail-view';

/**
 * One FAQ, read whole.
 *
 * The answer is rich text the storefront renders as HTML, and the list can
 * only show the question — so this is the first screen on which the answer is
 * legible. It goes through `app-content-viewer`, which escapes it and renders
 * the preview inside an empty-`sandbox` iframe rather than binding
 * `innerHTML`.
 *
 * `GET /faqs/{id}` (`Modules/Faqs/routes/tenant-api.php`) eager-loads
 * `['translations', 'faqCategory.translations']`, so the per-locale tabs come
 * from the one request this screen makes. The **category name** is not carried
 * by `FaqResource` itself — `Tenant\Faq\FaqResource` merges `baseFields()`,
 * whose `faq_category` is `whenLoaded('faqCategory')`, and the tenant resource
 * does not re-expose it as a typed field here — so the category is linked by
 * id rather than named.
 */
@Component({
  selector: 'app-faq-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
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
    EntityLinkComponent,
    HasPermissionDirective,
    StatusChipComponent,
  ],
  templateUrl: './faq-detail.component.html',
  styleUrl: '../faq-detail.scss',
})
export class FaqDetailComponent {
  private readonly api = inject(FaqsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly reloadRequest = new Subject<void>();

  readonly uiLocale = inject(LOCALE_ID);

  readonly permissions = FAQ_PERMISSIONS;
  readonly direction = faqLocaleDirection;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<Faq | null>(null);

  private readonly actions = createFaqActions('faqs', {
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
    ...faqLocaleTabs(this.record()?.translations, 'faqs.detail.locales.'),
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
    void this.router.navigate(['/faqs']);
  }

  editLink(record: Faq): (string | number)[] {
    return ['/faqs', record.id, 'edit'];
  }

  field(locale: string, key: keyof FaqTranslation & string): string {
    return translationField(this.record()?.translations, locale, key);
  }

  toggleActive(record: Faq): void {
    this.actions.toggleActive(
      { id: record.id, label: record.question, is_active: record.is_active },
      {
        onSuccess: () => this.reload(),
        onError: (error) => this.handleMutationNotFound(error),
      },
    );
  }

  confirmDelete(record: Faq): void {
    this.actions.confirmDelete(
      { id: record.id, label: record.question },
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
        // 404 means "not found" — another store's FAQ is indistinguishable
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
