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
import { ShippingMethod } from '@domain/models/shipping.model';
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
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { relatedDetailTabs } from '../../../relationships/related-detail-tabs';
import { ShippingApiService } from '../../services/shipping-api.service';
import { SHIPPING_METHOD_PERMISSIONS } from '../../shipping.permissions';
import { methodTypeLabels, methodTypeVariant } from '../shipping-views';

/**
 * One shipping method: how it is priced, and the rates that price it.
 *
 * The Rates tab is the canonical rate list scoped to this method.
 */
@Component({
  selector: 'app-shipping-method-detail',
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
    EntityLinkComponent,
    HasPermissionDirective,
    InfoCardComponent,
    StatusChipComponent,
  ],
  templateUrl: './shipping-method-detail.component.html',
  styleUrl: './shipping-method-detail.component.scss',
})
export class ShippingMethodDetailComponent {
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

  readonly permissions = SHIPPING_METHOD_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<ShippingMethod | null>(null);

  readonly typeLabels = translatedComputed(() => methodTypeLabels(this.i18n));
  readonly statusLabels = translatedComputed(() => ({
    true: this.i18n.instant('status.active'),
    false: this.i18n.instant('status.inactive'),
  }));
  readonly typeVariant = methodTypeVariant;

  readonly relatedTabs = computed(() => relatedDetailTabs('shipping-method', this.record()?.id));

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
    void this.router.navigate(['/shipping-methods']);
  }

  editLink(record: ShippingMethod): (string | number)[] {
    return ['/shipping-methods', record.id, 'edit'];
  }

  confirmDelete(record: ShippingMethod): void {
    this.confirm.run(
      {
        title: 'shippingMethods.delete.title',
        body: 'shippingMethods.delete.prompt',
        bodyParams: { name: record.name },
        confirmLabel: 'shippingMethods.actions.delete',
        destructive: true,
      },
      () => this.api.destroyMethod(record.id),
      {
        success: 'shippingMethods.delete.success',
        onSuccess: () => this.backToList(),
        onError: (error) => {
          if (error.statusCode === 404) {
            this.toast.info('shippingMethods.delete.notFound');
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

    return this.api.showMethod(id).pipe(
      tap((method) => {
        if (!method) {
          this.status.set('not-found');
          this.record.set(null);
          return;
        }
        this.record.set(method);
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
