import type { Subscription } from 'rxjs';
import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { RouterLink } from '@angular/router';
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
import { finalize } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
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
import { MyNotification } from '../../models/notification.model';
import { NotificationsApiService } from '../../services/notifications-api.service';
import { PollingNotificationTransport } from '../../services/notification-transport';
import {
  notificationChannelLabels,
  notificationStatusLabels,
  notificationStatusVariant,
} from '../notification-views';

/**
 * One notification from the reader's own inbox.
 *
 * **Opening does not mark it read.** `GET /notifications/{id}` is a pure read;
 * `POST /{id}/mark-as-read` is a separate call, so the acknowledgement stays an
 * explicit action rather than a side effect of looking. That also means a
 * message can be re-read without losing the unread marker that brought the
 * operator here.
 *
 * The `data` bag is whatever the sender attached — commonly a `url` pointing at
 * the record the message is about — so it is shown as JSON rather than
 * interpreted: nothing on this guard documents its shape.
 */
@Component({
  selector: 'app-notification-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    HasPermissionDirective,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    InfoCardComponent,
    JsonViewerComponent,
    StatusChipComponent,
  ],
  templateUrl: './notification-detail.component.html',
  styleUrl: './notification-detail.component.scss',
})
export class NotificationDetailComponent {
  private readonly api = inject(NotificationsApiService);
  private readonly transport = inject(PollingNotificationTransport);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private recordRead?: Subscription;
  private readonly locale = inject(LOCALE_ID);

  readonly status = signal<PageStatus>('loading');
  /**
   * A re-read of a record already on screen dims the body instead of replacing
   * it with the loading block, so acknowledging a message does not throw the
   * reader back to the top of a page they were part-way through.
   */
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<MyNotification | null>(null);
  readonly marking = signal(false);
  private readonly recordId = signal<number | null>(null);

  readonly channelLabels = translatedComputed(() => notificationChannelLabels(this.i18n));
  readonly statusLabels = translatedComputed(() => notificationStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('notifications.emptyValue'));
  readonly statusVariant = notificationStatusVariant;

  readonly tabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];

  readonly isUnread = computed(() => this.record()?.is_read === false);

  readonly detailRows = computed(() => {
    const notification = this.record();
    if (!notification) {
      return [];
    }

    return [
      {
        label: this.i18n.instant('notifications.columns.channel'),
        value: this.channelLabels()[notification.channel] ?? notification.channel,
      },
      {
        label: this.i18n.instant('notifications.columns.createdAt'),
        format: 'date' as const,
        value: this.formatDate(notification.created_at),
      },
      {
        label: this.i18n.instant('notifications.columns.sentAt'),
        format: 'date' as const,
        value: this.formatDate(notification.sent_at),
      },
      {
        label: this.i18n.instant('notifications.readState.read'),
        format: 'date' as const,
        value: this.formatDate(notification.read_at),
      },
    ];
  });

  /** Backend instants are UTC; render them in the reader's own timezone. */
  formatDate(value: string | null | undefined): string {
    return formatBackendUtcDateTime(value, this.locale, 'medium', this.dash());
  }

  constructor() {
    dashboardLanguageChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  actionUrl(row: MyNotification): string | null {
    const url = row.action_url;
    return url && /^\/(?!\/)[^\s\\]*$/.test(url) ? url : null;
  }

  backToInbox(): void {
    void this.router.navigate(['/notifications/inbox']);
  }

  reload(): void {
    this.recordRead?.unsubscribe();

    const id = this.recordId();
    if (id === null) {
      this.status.set('not-found');
      this.refreshing.set(false);
      this.record.set(null);
      return;
    }

    // First sight of this notification swaps in the loading block; a re-read of
    // the one already on screen only dims it.
    const isRefresh = this.record()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.status.set('loading');
    }

    this.recordRead = this.api
      .showMine(id)
      .pipe(
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (notification) => {
          if (!notification) {
            this.record.set(null);
            this.status.set('not-found');
            return;
          }
          this.record.set(notification);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.record.set(null);
            this.status.set('not-found');
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  markAsRead(): void {
    const id = this.recordId();
    if (id === null || this.marking() || !this.isUnread()) {
      return;
    }

    this.marking.set(true);
    // An acknowledgement happens in place: the message stays on screen, dimmed,
    // rather than being replaced by a loading block that loses the reader's
    // scroll position.
    this.refreshing.set(true);
    this.api
      .markMineAsRead(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.marking.set(false);
          // The route answers the updated row, so no refetch is needed — but
          // the bell still has to hear about it.
          if (updated) {
            this.record.set(updated);
            this.refreshing.set(false);
          } else {
            // `reload()` owns the flag from here: it re-raises it and clears it
            // in `finalize`.
            this.reload();
          }
          this.transport.refresh();
        },
        error: (error: ApiError) => {
          this.marking.set(false);
          this.refreshing.set(false);
          this.toast.error(error.message);
        },
      });
  }
}
