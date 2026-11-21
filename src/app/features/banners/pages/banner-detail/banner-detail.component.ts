import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';
import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { LifecycleCardComponent } from '@shared/components/lifecycle-card/lifecycle-card.component';
import { MatMenuModule } from '@angular/material/menu';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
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
import { merge, EMPTY, Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Banner } from '@domain/models/banner.model';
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
import { createBannerActions } from '../../banner-actions';
import { BANNER_PERMISSIONS } from '../../banners.permissions';
import { BannersApiService } from '../../services/banners-api.service';
import { bannerPlacementLabels, bannerStatusLabels, bannerTitle } from '../banner-list-view';

@Component({
  selector: 'app-banner-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ImagePreviewComponent,
    AppImageComponent,
    LifecycleCardComponent,
    MatMenuModule,
    DetailTabsComponent,
    DetailTabContentDirective,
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
  ],
  templateUrl: './banner-detail.component.html',
  styleUrl: './banner-detail.component.scss',
})
export class BannerDetailComponent {
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];
  private readonly api = inject(BannersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly reloadRequest = new Subject<void>();
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);

  readonly permissions = BANNER_PERMISSIONS;
  private readonly actions = createBannerActions({
    destroy: (id) => this.api.destroy(id),
    toggleActive: (id) => this.api.toggleActive(id),
  });

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<Banner | null>(null);
  readonly togglingId = this.actions.togglingId;
  readonly canPublish = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role, 'storefront.settings.manage'),
  );
  readonly titleFor = (row: Banner) => bannerTitle(row, this.i18n.language()) ?? '—';
  readonly statusLabels = translatedComputed(() => bannerStatusLabels(this.i18n));
  readonly placementLabels = translatedComputed(() => bannerPlacementLabels(this.i18n));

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
    void this.router.navigate(['/banners']);
  }

  editLink(record: Banner): (string | number)[] {
    return ['/banners', record.id, 'edit'];
  }

  toggleActive(record: Banner): void {
    this.actions.toggleActive(this.actionTarget(record), {
      onSuccess: () => this.reload(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  confirmDelete(record: Banner): void {
    this.actions.confirmDelete(this.actionTarget(record), {
      onSuccess: () => this.backToList(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  private actionTarget(record: Banner) {
    return {
      id: record.id,
      title: bannerTitle(record, this.i18n.language()) ?? null,
      is_active: record.is_active,
    };
  }

  translation(
    record: Banner,
    locale: 'en' | 'ar',
    field: 'title' | 'subtitle' | 'description' | 'slug',
  ): string {
    return translationField(record.translations, locale, field) || '—';
  }

  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.status.set('not-found');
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
