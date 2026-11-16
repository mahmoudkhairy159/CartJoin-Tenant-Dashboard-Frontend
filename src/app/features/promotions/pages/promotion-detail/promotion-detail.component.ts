import { LifecycleCardComponent } from '@shared/components/lifecycle-card/lifecycle-card.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { MatMenuModule } from '@angular/material/menu';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Promotion, canActivatePromotion } from '@domain/models/promotion.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import {
  DetailHeaderComponent,
  DetailHeaderMenuDirective,
} from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { PromotionsApiService } from '../../services/promotions-api.service';
import { PROMOTION_PERMISSIONS } from '../../promotions.permissions';
import { promotionStatusLabels, promotionStatusVariant } from '../promotion-views';

/**
 * One promotion: its window, and the rules and rewards it carries.
 *
 * Rules and rewards are eager-loaded on both index and show, so this page adds
 * the payloads rather than a second request. They are rendered as formatted
 * JSON because that is exactly what they are — no schema exists to lay out.
 */
@Component({
  selector: 'app-promotion-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LifecycleCardComponent,
    RelativeDateComponent,
    MatMenuModule,
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailHeaderMenuDirective,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    HasPermissionDirective,
    InfoCardComponent,
    JsonViewerComponent,
    StatusChipComponent,
  ],
  templateUrl: './promotion-detail.component.html',
  styleUrl: './promotion-detail.component.scss',
})
export class PromotionDetailComponent {
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];

  private readonly api = inject(PromotionsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();

  readonly permissions = PROMOTION_PERMISSIONS;
  readonly canActivate = canActivatePromotion;

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<Promotion | null>(null);
  /**
   * A refetch of a promotion already on screen. Kept apart from `status`, which
   * would swap the whole page for a loading block and throw the operator back
   * to the top after every action.
   */
  readonly refreshing = signal(false);
  readonly promotionId = signal<number | null>(null);

  readonly statusLabels = translatedComputed(() => promotionStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('promotions.emptyValue'));
  readonly statusVariant = promotionStatusVariant;

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.promotionId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.promotionId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/promotions']);
  }

  editLink(record: Promotion): (string | number)[] {
    return ['/promotions', record.id, 'edit'];
  }

  confirmActivate(record: Promotion): void {
    this.confirm.run(
      {
        title: 'promotions.activate.title',
        body: 'promotions.activate.prompt',
        bodyParams: { name: record.name },
        confirmLabel: 'promotions.actions.activate',
        destructive: false,
      },
      () => this.api.activate(record.id),
      {
        success: 'promotions.activate.success',
        onSuccess: () => this.reload(),
        onError: (error) => this.handleMutationNotFound(error),
      },
    );
  }

  confirmDelete(record: Promotion): void {
    this.confirm.run(
      {
        title: 'promotions.delete.title',
        body: 'promotions.delete.prompt',
        bodyParams: { name: record.name },
        confirmLabel: 'promotions.actions.delete',
        destructive: true,
      },
      () => this.api.destroy(record.id),
      {
        success: 'promotions.delete.success',
        onSuccess: () => this.backToList(),
        onError: (error) => this.handleMutationNotFound(error),
      },
    );
  }

  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.toast.info('promotions.delete.notFound');
      this.status.set('not-found');
      this.record.set(null);
      return true;
    }
    return false;
  }

  private load(id: number): void {
    // First paint blanks to the loading block; a refetch of a record already
    // on screen only dims it, so the page does not jump.
    if (this.record() !== null) {
      this.refreshing.set(true);
    } else {
      this.status.set('loading');
    }

    this.api
      .showRecord(id)
      .pipe(
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (promotion) => {
          if (!promotion) {
            this.status.set('not-found');
            this.record.set(null);
            return;
          }
          this.record.set(promotion);
          this.status.set('ready');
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
