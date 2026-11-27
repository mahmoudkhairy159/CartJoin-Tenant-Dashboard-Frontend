import { WebhookEventLabelPipe } from '../../webhook-event-label.pipe';
import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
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
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { exhaustMap, finalize, take, takeWhile, timer } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Webhook, WebhookDelivery, canRetryDelivery } from '@domain/models/webhook.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { WEBHOOK_DELIVERY_PERMISSIONS } from '../../webhooks.permissions';
import { WebhooksApiService } from '../../services/webhooks-api.service';
import {
  attemptTriggerLabels,
  deliveryStatusLabels,
  deliveryStatusVariant,
  httpStatusVariant,
} from '../webhook-views';

/**
 * One delivery: the payload that was sent, what came back, and every attempt.
 *
 * This is the **only** read that loads `attempts` — the log list does not — so
 * the per-attempt history exists on this page and nowhere else.
 *
 * The delivery is addressed by its `public_id`, the opaque string the resource
 * returns as `id`. The route therefore carries a string, not a number, and the
 * webhook it belongs to is fetched alongside because replayability depends on
 * the *webhook* being deliverable, not just on the delivery's status.
 */
@Component({
  selector: 'app-webhook-delivery-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    WebhookEventLabelPipe,
    BidiTranslateComponent,
    TranslatePipe,
    MatButtonModule,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    HasPermissionDirective,
    InfoCardComponent,
    JsonViewerComponent,
    StatusChipComponent,
  ],
  templateUrl: './webhook-delivery-detail.component.html',
  styleUrl: './webhook-delivery-detail.component.scss',
})
export class WebhookDeliveryDetailComponent {
  private readonly api = inject(WebhooksApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly locale = inject(LOCALE_ID);

  readonly permissions = WEBHOOK_DELIVERY_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  /**
   * A replay re-reads the delivery it is standing on. Dimming the body keeps
   * the attempt history in place instead of collapsing it into a spinner.
   */
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<WebhookDelivery | null>(null);
  readonly webhook = signal<Webhook | null>(null);
  readonly retrying = signal(false);
  private readonly webhookId = signal<number | null>(null);
  private readonly deliveryId = signal<string | null>(null);

  readonly statusLabels = translatedComputed(() => deliveryStatusLabels(this.i18n));
  readonly triggerLabels = translatedComputed(() => attemptTriggerLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('webhooks.emptyValue'));
  readonly statusVariant = deliveryStatusVariant;
  readonly httpVariant = httpStatusVariant;

  readonly tabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];

  readonly canRetry = computed(() => {
    const delivery = this.record();
    return delivery ? canRetryDelivery(delivery, this.webhook()) : false;
  });

  readonly detailRows = computed(() => {
    const delivery = this.record();
    if (!delivery) {
      return [];
    }

    return [
      {
        label: this.i18n.instant('webhooks.deliveryColumns.occurredAt'),
        format: 'date' as const,
        value: this.formatDate(delivery.occurred_at),
      },
      {
        label: this.i18n.instant('webhooks.deliveryColumns.attempts'),
        value: delivery.attempt_count,
      },
      {
        // Counted separately from automatic retries.
        label: this.i18n.instant('webhooks.fields.manualReplays'),
        value: delivery.manual_replay_count,
      },
      {
        label: this.i18n.instant('webhooks.fields.nextRetryAt'),
        format: 'date' as const,
        value: this.formatDate(delivery.next_retry_at),
      },
      {
        label: this.i18n.instant('webhooks.fields.deliveredAt'),
        format: 'date' as const,
        value: this.formatDate(delivery.delivered_at),
      },
      {
        label: this.i18n.instant('webhooks.fields.exhaustedAt'),
        format: 'date' as const,
        value: this.formatDate(delivery.exhausted_at),
      },
    ];
  });

  /** Backend instants are UTC; render them in the reader's own timezone. */
  formatDate(value: string | null | undefined): string {
    return formatBackendUtcDateTime(value, this.locale, 'medium', this.dash());
  }

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.webhookId.set(numericRouteId(params.get('id')));
      // An opaque public_id, so it is taken as-is rather than parsed.
      this.deliveryId.set(params.get('deliveryId'));
      this.reload();
    });
  }

  backToWebhook(): void {
    void this.router.navigate(['/webhooks', this.webhookId() ?? '']);
  }

  reload(): void {
    const webhookId = this.webhookId();
    const deliveryId = this.deliveryId();
    if (webhookId === null || !deliveryId) {
      this.refreshing.set(false);
      this.status.set('not-found');
      return;
    }

    const isRefresh = this.record()?.id === deliveryId;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.status.set('loading');
    }

    this.api
      .showDelivery(webhookId, deliveryId)
      .pipe(
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (delivery) => {
          if (!delivery) {
            this.status.set('not-found');
            return;
          }
          this.record.set(delivery);
          this.status.set('ready');
          this.loadWebhook(webhookId);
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

  /**
   * Replayability depends on the webhook being active and unblocked, which the
   * delivery does not carry — so it is read alongside. A failure here only
   * costs the retry control, never the page.
   */
  private loadWebhook(id: number): void {
    this.api
      .showRecord(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (webhook) => this.webhook.set(webhook ?? null),
        error: () => this.webhook.set(null),
      });
  }

  retry(): void {
    const webhookId = this.webhookId();
    const deliveryId = this.deliveryId();
    if (webhookId === null || !deliveryId || this.retrying()) {
      return;
    }

    this.retrying.set(true);
    this.api
      .retryDelivery(webhookId, deliveryId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (queued) => {
          this.toast.success('webhooks.retry.success');
          if (!queued?.replay_request) {
            this.retrying.set(false);
            this.reload();
            return;
          }
          this.record.update((current) => current ? { ...current, ...queued } : queued);
          const requestId = queued.replay_request.id;
          timer(0, 5000).pipe(
            take(122),
            takeWhile(() => this.webhookId() === webhookId && this.deliveryId() === deliveryId),
            exhaustMap(() => this.api.showDelivery(webhookId, deliveryId)),
            takeWhile((row) => row?.replay_request?.id === requestId && row.replay_request.status === 'PENDING', true),
            takeUntilDestroyed(this.destroyRef),
            finalize(() => this.retrying.set(false)),
          ).subscribe({
            next: (row) => { if (row && this.deliveryId() === deliveryId) this.record.set(row); },
            error: () => {},
          });
        },
        error: (error: ApiError) => {
          this.retrying.set(false);
          this.toast.error([404, 409].includes(error.statusCode) ? 'webhooks.retry.unavailable' : error.message);
        },
      });
  }
}
