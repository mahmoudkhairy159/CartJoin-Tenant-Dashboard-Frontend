import { WebhookEventLabelPipe } from '../../webhook-event-label.pipe';
import { PlanActionStatusComponent, TenantFeatureAccessStore, planErrorKey } from '@core/authorization/tenant-feature-access.store';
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
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { exhaustMap, finalize, take, takeWhile, timer } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { WebhookDeliveryListQuery } from '../../models/webhook-filters.model';
import { WebhookMetrics } from '@domain/models/webhook.model';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  WEBHOOK_DELIVERY_STATUS_NAMES,
  Webhook,
  WebhookDelivery,
  canRetryDelivery,
  isWebhookDeliverable,
} from '@domain/models/webhook.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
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
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { WEBHOOK_DELIVERY_PERMISSIONS, WEBHOOK_PERMISSIONS } from '../../webhooks.permissions';
import { WebhooksApiService } from '../../services/webhooks-api.service';
import {
  deliveryStatusLabels,
  deliveryStatusVariant,
  webhookHealth,
  webhookHealthLabels,
  webhookHealthVariant,
} from '../webhook-views';

/** How many deliveries one page of the log holds. */
const DELIVERY_PAGE_SIZE = 15;

/**
 * One webhook: its configuration, its health, and its delivery log.
 *
 * ⚠️ **The signing secret is shown once.** It is returned only by the create
 * and rotate calls, so this page reveals it when it arrives through router
 * state (straight after a create) or from a rotation performed here — and says
 * plainly that it cannot be read back.
 *
 * ⚠️ **Blocked is a platform decision.** `blocked_at` is `prohibited` on both
 * write requests, so nothing here can lift it; the page explains the state and
 * shows the reason rather than offering a control that would 422.
 *
 * The deliveries tab is a plain paginated table rather than a
 * `RELATED_LIST_SCOPE` list: deliveries have no list screen of their own to
 * reuse, and their parent is the path, not a filter.
 *
 * Test and retry both answer **202** with the delivery as it stands — the work
 * is queued — so each success refetches the log rather than claiming an
 * outcome it cannot know yet.
 */
@Component({
  selector: 'app-webhook-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    WebhookEventLabelPipe,
    PlanActionStatusComponent,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    ActionButtonComponent,
    AlertComponent,
    DataTableCellDirective,
    DataTableComponent,
    DetailHeaderComponent,
    DetailHeaderMenuDirective,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EmptyStateComponent,
    HasPermissionDirective,
    InfoCardComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './webhook-detail.component.html',
  styleUrl: './webhook-detail.component.scss',
})
export class WebhookDetailComponent {
  readonly access = inject(TenantFeatureAccessStore);
  private readonly api = inject(WebhooksApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();
  private readonly locale = inject(LOCALE_ID);

  readonly permissions = WEBHOOK_PERMISSIONS;
  readonly deliveryPermissions = WEBHOOK_DELIVERY_PERMISSIONS;
  readonly deliveryStatuses = WEBHOOK_DELIVERY_STATUS_NAMES;

  readonly status = signal<PageStatus>('loading');
  /**
   * A re-read of the webhook already on screen dims the body rather than
   * replacing it, so a rotation or a retry keeps the reader where they were.
   */
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<Webhook | null>(null);
  private readonly recordId = signal<number | null>(null);

  /**
   * The plaintext secret, when this session has seen one: handed over in
   * router state by the create form, or returned by a rotation here. It is
   * never fetched, because no read returns it.
   */
  readonly revealedSecret = signal<string | null>(null);

  readonly deliveries = signal<Paginated<WebhookDelivery> | null>(null);
  readonly deliveryStatus = signal<PageStatus>('loading');
  readonly retryingId = signal<string | null>(null);
  readonly testEvent = signal('');
  readonly testOutcome = signal<string | null>(null);

  readonly healthLabels = translatedComputed(() => webhookHealthLabels(this.i18n));
  readonly statusLabels = translatedComputed(() => deliveryStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('webhooks.emptyValue'));
  readonly healthVariant = webhookHealthVariant;
  readonly statusVariant = deliveryStatusVariant;

  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  readonly canReadDeliveries = computed(() =>
    this.permissionService.hasAny(this.session.tenantAdmin()?.role, WEBHOOK_DELIVERY_PERMISSIONS.show),
  );
  readonly metrics = signal<WebhookMetrics | null>(null);
  readonly eventNames = signal<readonly string[]>([]);
  readonly deliveryFilters = signal<WebhookDeliveryListQuery>({});

  readonly tabs = computed(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    ...(this.canReadDeliveries() ? [{ id: 'deliveries', labelKey: 'webhooks.tabs.deliveries', icon: 'ri-send-plane-line' }] : []),
  ]);

  readonly health = computed(() => {
    const webhook = this.record();
    return webhook ? webhookHealth(webhook) : 'inactive';
  });

  readonly deliverable = computed(() => {
    const webhook = this.record();
    return webhook ? isWebhookDeliverable(webhook) : false;
  });

  readonly deliveryColumns = translatedComputed<readonly DataTableColumn<WebhookDelivery>[]>(() => {
    const dash = this.i18n.instant('webhooks.emptyValue');

    return [
      { key: 'event_type', header: this.i18n.instant('webhooks.deliveryColumns.event') },
      { key: 'status', header: this.i18n.instant('webhooks.deliveryColumns.status') },
      {
        key: 'http_status_code',
        header: this.i18n.instant('webhooks.deliveryColumns.httpStatus'),
        cell: (row) => row.http_status_code ?? dash,
        align: 'end',
      },
      {
        key: 'attempt_count',
        header: this.i18n.instant('webhooks.deliveryColumns.attempts'),
        cell: (row) => row.attempt_count,
        align: 'end',
      },
      {
        key: 'occurred_at',
        header: this.i18n.instant('webhooks.deliveryColumns.occurredAt'),
        cell: (row) => formatBackendUtcDateTime(row.occurred_at, this.locale, 'medium', dash),
      },
      { key: 'actions', header: this.i18n.instant('table.columns.actions'), align: 'end' },
    ];
  });

  constructor() {
    const navigation = this.router.currentNavigation();
    const reveal = navigation?.extras.info as { webhookId?: number; secret?: string } | undefined;
    if (navigation?.extras.state) {
      delete navigation.extras.state['secret'];
    }
    const storedState = history.state as Record<string, unknown> | null;
    if (storedState && Object.hasOwn(storedState, 'secret')) {
      const state = { ...storedState };
      delete state['secret'];
      history.replaceState(state, '');
    }

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.recordId.set(id);
      this.revealedSecret.set(id !== null && reveal?.webhookId === id ? reveal.secret ?? null : null);
      if (reveal) {
        reveal.secret = undefined;
      }
      this.reload();
    });
  }

  backToList(): void {
    void this.router.navigate(['/webhooks']);
  }

  reload(): void {
    const id = this.recordId();
    if (id === null) {
      this.refreshing.set(false);
      this.status.set('not-found');
      return;
    }

    const isRefresh = this.record()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.status.set('loading');
    }

    this.api
      .showRecord(id)
      .pipe(
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (webhook) => {
          if (!webhook) {
            this.status.set('not-found');
            return;
          }
          this.record.set(webhook);
          this.status.set('ready');
          this.loadDeliveries();
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  loadDeliveries(page = 1): void {
    const id = this.recordId();
    if (id === null) {
      return;
    }

    if (!this.canReadDeliveries()) return;

    this.deliveryStatus.set('loading');
    this.api
      .listDeliveries(id, { ...this.deliveryFilters(), page, per_page: DELIVERY_PAGE_SIZE })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.deliveries.set(result ?? null);
          this.deliveryStatus.set('ready');
        },
        // A 403 here is a permission error, not a missing log: the delivery
        // list has its own key, so a role may read the webhook and not its
        // deliveries.
        error: () => this.deliveryStatus.set('error'),
      });
  }

  filterDeliveries(key: 'status' | 'eventType', value: string): void {
    this.deliveryFilters.update((filters) => ({ ...filters, [key]: value || undefined }));
    this.loadDeliveries();
  }

  loadMetrics(): void {
    const id = this.recordId();
    if (id === null || !this.canReadDeliveries()) return;
    if (this.eventNames().length === 0) {
      this.api.eventCatalog().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (catalog) => this.eventNames.set(catalog?.events.map((event) => event.name) ?? []),
        error: () => this.eventNames.set([]),
      });
    }
    this.api.deliveryMetrics(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (metrics) => this.metrics.set(metrics ?? null),
      error: () => this.toast.error('errors.generic'),
    });
  }

  applyDeliveryPage(event: { page: number; per_page: number }): void {
    this.loadDeliveries(event.page);
  }

  deliveryLink(row: WebhookDelivery): (string | number)[] {
    return ['/webhooks', this.recordId() ?? 0, 'deliveries', row.id];
  }

  canRetry(row: WebhookDelivery): boolean {
    return canRetryDelivery(row, this.record());
  }

  formatDate(value: string | null | undefined): string {
    return formatBackendUtcDateTime(value, this.locale, 'medium', this.dash());
  }

  /** Queues a test payload against the live endpoint. Its own permission key. */
  sendTest(): void {
    const id = this.recordId();
    if (id === null || this.record()?.is_blocked || this.access.reason('tenant.webhooks.create')) {
      return;
    }

    this.confirm.run(
      {
        title: 'webhooks.test.title',
        body: 'webhooks.test.prompt',
        confirmLabel: 'webhooks.test.confirm',
        destructive: false,
      },
      () => this.api.sendTest(id, {}, this.testEvent() || undefined),
      {
        success: 'webhooks.test.success',
        onSuccess: (delivery) => {
          this.loadDeliveries();
          if (!delivery) return;
          this.testOutcome.set(delivery.status);

          if (!this.canReadDeliveries()) {
            timer(0, 5000).pipe(
              take(122),
              takeWhile(() => this.recordId() === id),
              exhaustMap(() => this.api.showRecord(id)),
              takeWhile((webhook) => webhook?.needs_verification === true, true),
              takeUntilDestroyed(this.destroyRef),
            ).subscribe({
              next: (webhook) => {
                if (webhook && this.recordId() === id) this.record.set(webhook);
              },
              error: () => {},
            });
            return;
          }
          timer(0, 5000).pipe(
            take(122),
            takeWhile(() => this.recordId() === id),
            exhaustMap(() => this.api.showDelivery(id, delivery.id)),
            takeWhile((row) => row?.status === 'PENDING', true),
            takeUntilDestroyed(this.destroyRef),
          ).subscribe({
            next: (row) => {
              if (row && this.recordId() === id) {
                this.testOutcome.set(row.status);
                if (row.status !== 'PENDING') this.reload();
              }
            },
            error: () => {},
          });
        },
        onError: (error) => {
          const reason = planErrorKey(error);
          if (!reason) return false;
          this.access.refresh();
          this.toast.error(reason);
          return true;
        },
      },
    );
  }

  rotateSecret(withOverlap = false): void {
    const id = this.recordId();
    if (id === null) {
      return;
    }

    this.confirm.run(
      {
        title: 'webhooks.rotate.title',
        body: withOverlap ? 'webhooks.rotate.overlapPrompt' : 'webhooks.rotate.prompt',
        confirmLabel: 'webhooks.rotate.confirm',
        destructive: true,
      },
      () => this.api.rotateSecret(id, {}, withOverlap ? 24 : 0),
      {
        success: 'webhooks.rotate.success',
        onSuccess: (rotated) => {
          if (rotated) {
            this.record.set(rotated.webhook);
            this.revealedSecret.set(rotated.secret);
          } else {
            this.reload();
          }
        },
      },
    );
  }

  revokePreviousSecret(): void {
    const id = this.recordId();
    if (id === null) return;

    this.confirm.run(
      {
        title: 'webhooks.rotate.revoke',
        body: 'webhooks.rotate.revokePrompt',
        confirmLabel: 'webhooks.rotate.revoke',
        destructive: true,
      },
      () => this.api.revokePreviousSecret(id),
      { success: 'webhooks.rotate.revokeSuccess', onSuccess: () => this.reload() },
    );
  }

  dismissSecret(): void {
    this.revealedSecret.set(null);
  }

  retryDelivery(row: WebhookDelivery): void {
    const id = this.recordId();
    if (id === null || this.retryingId() !== null) {
      return;
    }

    this.retryingId.set(row.id);
    this.api
      .retryDelivery(id, row.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.retryingId.set(null);
          this.toast.success('webhooks.retry.success');
          this.loadDeliveries();
        },
        error: (error: ApiError) => {
          this.retryingId.set(null);
          // A refused replay is a 404, indistinguishable from a delivery that
          // is gone — so the message says the delivery can no longer be
          // replayed rather than guessing which it was.
          this.toast.error(error.statusCode === 404 ? 'webhooks.retry.unavailable' : error.message);
        },
      });
  }
}
