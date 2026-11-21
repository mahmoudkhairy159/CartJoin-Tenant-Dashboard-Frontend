import { CmsEditorialControlsComponent } from '../../components/cms-editorial-controls/cms-editorial-controls.component';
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
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuTranslation,
} from '@domain/models/cms.model';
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
import { createCmsActions } from '../../cms-actions';
import { NAVIGATION_MENU_PERMISSIONS } from '../../cms.permissions';
import { NavigationMenusApiService } from '../../services/cms-api.service';
import {
  CMS_OVERVIEW_TAB,
  activeLabels,
  cmsLocaleTabs,
  localeDirection,
  navigationLinkTypeIcon,
  navigationLinkTypeLabels,
} from '../cms-views';

/**
 * One navigation menu, with the structure the storefront actually renders.
 *
 * This screen exists because `show` is the **only** route that resolves an
 * item's link target: `NavigationMenuController::show` runs
 * `resolveItemTargets()` over the loaded items, while the index serialises the
 * raw `(entity_type, entity_id)` pair. A menu's real shape is therefore not
 * visible from the list at all.
 *
 * A menu carries no rich body, so there is no `app-content-viewer` here — the
 * items are structured data, and rendering them as escaped text in a frame
 * would say less, not more.
 */
@Component({
  selector: 'app-navigation-menu-detail',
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
    DetailHeaderComponent,
    DetailHeaderMenuDirective,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityCardComponent,
    HasPermissionDirective,
    StatusChipComponent,
  ],
  templateUrl: './navigation-menu-detail.component.html',
  styleUrl: '../cms-detail.scss',
})
export class NavigationMenuDetailComponent {
  private readonly api = inject(NavigationMenusApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly reloadRequest = new Subject<void>();

  readonly permissions = NAVIGATION_MENU_PERMISSIONS;
  readonly direction = localeDirection;
  readonly linkIcon = navigationLinkTypeIcon;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<NavigationMenu | null>(null);

  private readonly actions = createCmsActions('navigationMenus', {
    destroy: (id) => this.api.destroy(id),
    changeVisibility: (target) => this.api.changeVisibility(target.id, target.revision, target.active),
  });
  readonly togglingId = this.actions.togglingId;

  readonly statusLabels = translatedComputed(() => activeLabels(this.i18n));
  readonly linkTypeLabels = translatedComputed(() => navigationLinkTypeLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('cmsPages.emptyValue'));

  readonly items = computed<readonly NavigationMenuItem[]>(() => this.record()?.items ?? []);

  readonly tabs = computed(() => [
    CMS_OVERVIEW_TAB,
    ...cmsLocaleTabs(this.record()?.translations, 'navigationMenus.detail.locales.'),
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
    void this.router.navigate(['/cms/navigation-menus']);
  }

  editLink(record: NavigationMenu): (string | number)[] {
    return ['/cms/navigation-menus', record.id, 'edit'];
  }

  field(locale: string, key: keyof NavigationMenuTranslation & string): string {
    return translationField(this.record()?.translations, locale, key);
  }

  /** The label a nested item hangs under, so the tree reads without indenting logic. */
  isNested(item: NavigationMenuItem): boolean {
    return item.parent_id !== null && item.parent_id !== undefined;
  }

  toggleActive(record: NavigationMenu): void {
    if (record.moderation_held_at) return;
    this.actions.toggleActive(
      { id: record.id, label: record.name, active: record.is_active !== 1, revision: record.revision ?? 0 },
      {
        onSuccess: () => this.reload(),
        onError: (error) => this.handleMutationNotFound(error),
      },
    );
  }

  confirmDelete(record: NavigationMenu): void {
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
