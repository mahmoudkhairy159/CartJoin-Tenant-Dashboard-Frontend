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
import { finalize } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { User } from '@domain/models/user.model';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  DetailHeaderComponent,
  DetailHeaderMenuDirective,
} from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { personInitials } from '@shared/utils/person-initials';
import { USERS_PERMISSIONS } from '../../users.permissions';
import { UsersApiService } from '../../services/users-api.service';
import { createUserActions } from '../../user-actions';
import { userActiveLabels, userBlockedLabels, userVerifiedLabels } from '../../user-status-labels';

@Component({
  selector: 'app-user-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatMenuModule,
    DetailTabsComponent,
    DetailTabContentDirective,
    RouterLink,
    TranslatePipe,
    HasPermissionDirective,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailHeaderMenuDirective,
    DetailPageComponent,
    InfoCardComponent,
    LocalDateTimePipe,
    StatusChipComponent,
  ],
  templateUrl: './user-detail.component.html',
})
export class UserDetailComponent {
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];
  private readonly usersApi = inject(UsersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly actions = createUserActions(this.usersApi);

  readonly createPermission = USERS_PERMISSIONS.create;
  readonly updatePermission = USERS_PERMISSIONS.update;
  readonly destroyPermission = USERS_PERMISSIONS.destroy;
  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly user = signal<User | null>(null);
  readonly initials = computed(() => personInitials(this.user()?.name ?? ''));
  readonly headerSubtitle = computed(() => this.user()?.email || this.user()?.phone || '');
  readonly activeLabels = translatedComputed(() => userActiveLabels(this.i18n));
  readonly blockedLabels = translatedComputed(() => userBlockedLabels(this.i18n));
  readonly verifiedLabels = translatedComputed(() => userVerifiedLabels(this.i18n));
  readonly selfDeletedLabels = translatedComputed(() => ({
    'self-deleted': this.i18n.instant('users.status.selfDeleted'),
  }));
  /**
   * Centrally registered in `related-detail-tabs.ts` (`case 'user'`): the
   * customer's orders (`OrderFilter::userId()`) and return requests
   * (`ReturnRequestFilter::userId()`).
   */
  readonly relatedTabs = computed(() => relatedDetailTabs('user', this.user()?.id));

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
  }

  reload(): void {
    const id = numericRouteId(this.route.snapshot.paramMap.get('id'));
    if (id === null) {
      this.status.set('not-found');
      this.refreshing.set(false);
      this.user.set(null);
      return;
    }
    const isRefresh = this.user()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.user.set(null);
      this.status.set('loading');
    }
    this.usersApi
      .show(id)
      .pipe(
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (user) => {
          if (!user) {
            this.status.set('not-found');
            this.user.set(null);
            return;
          }
          this.user.set(user);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.user.set(null);
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  confirmInvite(user: User): void {
    this.actions.confirmInvite(user);
  }

  confirmToggleActive(user: User): void {
    this.actions.confirmToggleActive(user, { onSuccess: () => this.reload() });
  }

  confirmDelete(user: User): void {
    this.actions.confirmDelete(user, {
      onSuccess: () => this.backToList(),
      onError: (error) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.user.set(null);
          return true;
        }
        return false;
      },
    });
  }

  backToList(): void {
    void this.router.navigate(['/users']);
  }

  value(value: string | number | null | undefined): string | number {
    return value ?? this.i18n.instant('users.detail.emptyValue');
  }

  /** Locale code → display name; unknown codes fall back to the raw code. */
  languageLabel(code: string | null): string {
    if (!code) {
      return this.i18n.instant('users.detail.emptyValue');
    }
    if (code === 'en') {
      return this.i18n.instant('appearance.languageEnglish');
    }
    if (code === 'ar') {
      return this.i18n.instant('appearance.languageArabic');
    }
    return code;
  }
}
