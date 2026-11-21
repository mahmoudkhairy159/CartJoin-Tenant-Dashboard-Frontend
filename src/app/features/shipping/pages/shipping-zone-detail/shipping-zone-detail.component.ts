import { LifecycleCardComponent } from '@shared/components/lifecycle-card/lifecycle-card.component';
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
import { ToastService } from '@core/notifications/toast.service';
import { ShippingZone } from '@domain/models/shipping.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import {
  DetailTabContentDirective,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import {
  DetailHeaderComponent,
  DetailHeaderMenuDirective,
} from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { relatedDetailTabs } from '../../../relationships/related-detail-tabs';
import { ShippingApiService } from '../../services/shipping-api.service';
import { SHIPPING_ZONE_PERMISSIONS } from '../../shipping.permissions';
import { regionTypeLabels } from '../shipping-views';

/**
 * One zone: what it covers, and the methods that ship into it.
 *
 * The Methods tab is the canonical method list scoped to this zone, so it
 * brings its own paging, filters, actions and states with it.
 */
@Component({
  selector: 'app-shipping-zone-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LifecycleCardComponent,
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
    StatusChipComponent,
  ],
  templateUrl: './shipping-zone-detail.component.html',
  styleUrl: './shipping-zone-detail.component.scss',
})
export class ShippingZoneDetailComponent {
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];

  private readonly api = inject(ShippingApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly confirm = createConfirmAction();
  private readonly reloadRequest = new Subject<void>();

  readonly permissions = SHIPPING_ZONE_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<ShippingZone | null>(null);

  readonly statusLabels = translatedComputed(() => ({
    true: this.i18n.instant('status.active'),
    false: this.i18n.instant('status.inactive'),
  }));
  readonly typeLabels = translatedComputed(() => regionTypeLabels(this.i18n));

  readonly relatedTabs = computed(() => relatedDetailTabs('shipping-zone', this.record()?.id));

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
    void this.router.navigate(['/shipping-zones']);
  }

  editLink(record: ShippingZone): (string | number)[] {
    return ['/shipping-zones', record.id, 'edit'];
  }

  confirmDelete(record: ShippingZone): void {
    this.confirm.run(
      {
        title: 'shippingZones.delete.title',
        body: 'shippingZones.delete.prompt',
        bodyParams: { name: record.name },
        confirmLabel: 'shippingZones.actions.delete',
        destructive: true,
      },
      () => this.api.destroyZone(record.id),
      {
        success: 'shippingZones.delete.success',
        onSuccess: () => this.backToList(),
        onError: (error) => {
          if (error.statusCode === 404) {
            this.toast.info('shippingZones.delete.notFound');
            this.status.set('not-found');
            this.record.set(null);
            return true;
          }
          return false;
        },
      },
    );
  }

  private load(id: number) {
    const isRefresh = this.record()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.status.set('loading');
    }

    return this.api.showZone(id).pipe(
      tap((zone) => {
        if (!zone) {
          this.status.set('not-found');
          this.record.set(null);
          return;
        }
        this.record.set(zone);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.record.set(null);
          return of(undefined);
        }
        this.errorMessage.set(error.message || 'errors.generic');
        this.status.set('error');
        return of(undefined);
      }),
      finalize(() => this.refreshing.set(false)),
    );
  }
}
