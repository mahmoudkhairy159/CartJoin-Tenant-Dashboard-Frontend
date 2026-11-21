import type { Subscription } from 'rxjs';
import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';
import { LifecycleCardComponent } from '@shared/components/lifecycle-card/lifecycle-card.component';
import { DateRangeComponent } from '@shared/components/date-range/date-range.component';
import { MatMenuModule } from '@angular/material/menu';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { ToastService } from '@core/notifications/toast.service';
import { CouponDetail, CouponRedemption, hasRedemptions } from '@domain/models/coupon.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import {
  DetailHeaderComponent,
  DetailHeaderMenuDirective,
} from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { CouponRedemptionPageQuery } from '../../models/coupon-filters.model';
import { CouponsApiService } from '../../services/coupons-api.service';
import { COUPON_PERMISSIONS } from '../../coupons.permissions';
import {
  couponStatusLabels,
  couponTypeLabels,
  couponTypeVariant,
  redemptionColumns,
  redemptionFilters,
  redemptionStatusLabels,
  redemptionStatusVariant,
  usageLabel,
  windowLabel,
} from '../coupon-views';

/**
 * One coupon: how it discounts, what it is restricted to, and who used it.
 *
 * **The redemptions tab keeps its own paging state rather than the URL's.**
 * `GET /coupons/{id}/redemptions` is a nested route, not a filter on a flat
 * index, so it cannot be served by the shared related-list machinery — and two
 * `ListPageController`s on one route would fight over the same `page` and
 * `search` query params. The tab therefore fetches for itself.
 */
@Component({
  selector: 'app-coupon-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LifecycleCardComponent,
    DateRangeComponent,
    MatMenuModule,
    MoneyPipe,
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DetailHeaderComponent,
    DetailHeaderMenuDirective,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EmptyStateComponent,
    EntityCardComponent,
    EntityLinkComponent,
    ErrorStateComponent,
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './coupon-detail.component.html',
  styleUrl: './coupon-detail.component.scss',
})
export class CouponDetailComponent {
  private readonly api = inject(CouponsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly toast = inject(ToastService);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private recordRead?: Subscription;
  private readonly confirm = createConfirmAction();

  readonly permissions = COUPON_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<CouponDetail | null>(null);
  /**
   * A refetch of a coupon already on screen. Kept apart from `status`, which
   * would swap the whole page for a loading block and throw the operator back
   * to the top after every action.
   */
  readonly refreshing = signal(false);
  readonly couponId = signal<number | null>(null);

  readonly redemptionStatus = signal<PageStatus>('loading');
  readonly redemptionError = signal('errors.generic');
  readonly redemptionPage = signal<Paginated<CouponRedemption> | null>(null);
  private readonly redemptionQuery = signal<CouponRedemptionPageQuery>({});

  readonly typeLabels = translatedComputed(() => couponTypeLabels(this.i18n));
  readonly statusLabels = translatedComputed(() => couponStatusLabels(this.i18n));
  readonly redemptionColumnDefs = translatedComputed(() =>
    redemptionColumns(this.i18n, this.locale),
  );
  readonly redemptionFilterDefs = translatedComputed(() => redemptionFilters(this.i18n));
  readonly redemptionStatusLabelMap = translatedComputed(() => redemptionStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('coupons.emptyValue'));
  readonly typeVariant = couponTypeVariant;
  readonly redemptionVariant = redemptionStatusVariant;

  readonly tabs = computed(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'redemptions',
      labelKey: 'couponRedemptions.title',
      icon: 'ri-history-line',
      permission: this.permissions.redemptions,
      count: this.redemptionPage()?.pagination.total ?? null,
    },
  ]);

  readonly isRedemptionFiltered = computed(() => this.redemptionQuery().status !== undefined);

  constructor() {
    dashboardLanguageChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.couponId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.couponId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/coupons']);
  }

  editLink(record: CouponDetail): (string | number)[] {
    return ['/coupons', record.id, 'edit'];
  }

  usageText(record: CouponDetail): string {
    return usageLabel(this.i18n, record);
  }

  windowText(record: CouponDetail): string {
    return windowLabel(this.i18n, this.locale, record);
  }

  /**
   * `product_ids`/`category_ids` are plucked ids with no names attached, so the
   * overview reports how many there are rather than inventing labels for them.
   */

  // ------------------------------------------------------------------
  // Redemptions — own paging, because the route is nested
  // ------------------------------------------------------------------

  applyRedemptionFilters(query: FilterBarQuery): void {
    const status = query['status'];
    this.redemptionQuery.set({
      status: typeof status === 'string' ? (status as never) : undefined,
    });
    this.loadRedemptions();
  }

  applyRedemptionPage(event: { page: number; per_page: number }): void {
    this.redemptionQuery.update((current) => ({
      ...current,
      page: event.page,
      per_page: event.per_page,
    }));
    this.loadRedemptions();
  }

  clearRedemptionFilters(): void {
    this.redemptionQuery.set({});
    this.loadRedemptions();
  }

  retryRedemptions(): void {
    this.loadRedemptions();
  }

  private canReadRedemptions(): boolean {
    return this.permissionService.has(
      this.session.tenantAdmin()?.role,
      this.permissions.redemptions,
    );
  }

  private loadRedemptions(): void {
    const id = this.couponId();
    if (id === null || !this.canReadRedemptions()) {
      return;
    }

    this.redemptionStatus.set('loading');
    this.api
      .listRedemptions(id, this.redemptionQuery())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.redemptionPage.set(page ?? null);
          this.redemptionStatus.set('ready');
        },
        error: (error: ApiError) => {
          this.redemptionError.set(error.message || 'errors.generic');
          this.redemptionStatus.set('error');
        },
      });
  }

  confirmDelete(record: CouponDetail): void {
    this.confirm.run(
      {
        title: 'coupons.delete.title',
        body: hasRedemptions(record) ? 'coupons.delete.promptRedeemed' : 'coupons.delete.prompt',
        bodyParams: { code: record.code },
        confirmLabel: 'coupons.actions.delete',
        destructive: true,
      },
      () => this.api.destroy(record.id),
      {
        success: 'coupons.delete.success',
        onSuccess: () => this.backToList(),
        onError: (error) => {
          if (error.statusCode === 404) {
            this.toast.info('coupons.delete.notFound');
            this.status.set('not-found');
            this.record.set(null);
            return true;
          }
          return false;
        },
      },
    );
  }

  private load(id: number): void {
    this.recordRead?.unsubscribe();

    // First paint blanks to the loading block; a refetch of a record already
    // on screen only dims it, so the page does not jump.
    if (this.record() !== null) {
      this.refreshing.set(true);
    } else {
      this.status.set('loading');
    }

    this.recordRead = this.api
      .showRecord(id)
      .pipe(
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (coupon) => {
          if (!coupon) {
            this.status.set('not-found');
            this.record.set(null);
            return;
          }
          this.record.set(coupon);
          this.status.set('ready');
          // The tab's content is lazy but its data is not — `matTabContent`
          // offers no first-open hook. Gated on the key, because
          // `coupons.redemptions.show` is a separate grant and firing the
          // request without it would toast a 403 on a page the role may read.
          if (this.canReadRedemptions()) {
            this.loadRedemptions();
          }
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.record.set(null);
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }
}
