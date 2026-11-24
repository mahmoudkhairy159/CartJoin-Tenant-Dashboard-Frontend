import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { ListPageController } from '@shared/utils/list-page';
import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_STATUSES,
  MyNotification,
} from '../../models/notification.model';
import {
  NOTIFICATION_INBOX_FILTER_SPEC,
  NotificationInboxFilters,
} from '../../models/notification-filters.model';
import { NotificationsApiService } from '../../services/notifications-api.service';
import { PollingNotificationTransport } from '../../services/notification-transport';
import {
  notificationChannelLabels,
  notificationStatusLabels,
  notificationStatusVariant,
} from '../notification-views';

/**
 * The signed-in admin's own inbox — the page the header bell's "view all"
 * points at.
 *
 * **Not gated.** Every route in the module is `auth:tenant-api` only, with no
 * `tenant_acl.php` behind it: an operator's own messages are theirs, so there
 * is no permission to check and no `*appHasPermission` anywhere on this screen.
 *
 * **Every row is the reader's own.** `BaseUserNotificationController` scopes by
 * `(user_id, user_type)`, so there is no recipient column and no recipient
 * filter — only `read`, `channel`, `status` and `search`, which is the whole of
 * `NotificationIndexRequest`.
 *
 * Marking one read, or all of them, also updates the bell: both go through the
 * shared transport so the badge and this list cannot disagree.
 */
@Component({
  selector: 'app-notification-inbox',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './notification-inbox.component.html',
  styleUrl: './notification-inbox.component.scss',
})
export class NotificationInboxComponent implements OnInit {
  private readonly api = inject(NotificationsApiService);
  private readonly transport = inject(PollingNotificationTransport);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly locale = inject(LOCALE_ID);

  readonly statusVariant = notificationStatusVariant;
  readonly markingId = signal<number | null>(null);
  readonly markingAll = signal(false);
  readonly hasUnread = computed(() => {
    const page = this.page();
    if (page && 'unread_count' in page && typeof page.unread_count === 'number') {
      return page.unread_count > 0;
    }
    return page?.items.some((row) => !row.is_read) ?? false;
  });

  private list!: ListPageController<MyNotification, NotificationInboxFilters>;

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage(): Signal<string> {
    return this.list.errorMessage;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }

  readonly channelLabels = translatedComputed(() => notificationChannelLabels(this.i18n));
  readonly statusLabels = translatedComputed(() => notificationStatusLabels(this.i18n));
  readonly readLabels = translatedComputed<Record<string | number, string>>(() => ({
    0: this.i18n.instant('notifications.readState.unread'),
    1: this.i18n.instant('notifications.readState.read'),
  }));
  readonly dash = translatedComputed(() => this.i18n.instant('notifications.emptyValue'));

  readonly columns = translatedComputed<readonly DataTableColumn<MyNotification>[]>(() => {
    const dash = this.i18n.instant('notifications.emptyValue');

    return [
      { key: 'title', header: this.i18n.instant('notifications.columns.title') },
      {
        key: 'message',
        header: this.i18n.instant('notifications.columns.message'),
        cell: (row) => row.message || dash,
      },
      { key: 'channel', header: this.i18n.instant('notifications.columns.channel') },
      { key: 'status', header: this.i18n.instant('notifications.columns.status') },
      { key: 'is_read', header: this.i18n.instant('notifications.columns.readState') },
      {
        key: 'created_at',
        header: this.i18n.instant('notifications.columns.createdAt'),
        cell: (row) => formatBackendUtcDateTime(row.created_at, this.locale, 'medium', dash),
      },
      { key: 'actions', header: this.i18n.instant('table.columns.actions'), align: 'end' },
    ];
  });

  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() => {
    const channels = notificationChannelLabels(this.i18n);
    const statuses = notificationStatusLabels(this.i18n);

    return [
      {
        key: 'read',
        label: this.i18n.instant('notifications.filters.readState'),
        options: [
          { label: this.i18n.instant('notifications.readState.unread'), value: 0 },
          { label: this.i18n.instant('notifications.readState.read'), value: 1 },
        ],
      },
      {
        // A real filter here, unlike the admin list: nothing overrides it
        // server-side, so email and SMS rows are reachable.
        key: 'channel',
        label: this.i18n.instant('notifications.filters.channel'),
        options: NOTIFICATION_CHANNELS.map((channel) => ({
          label: channels[channel] ?? channel,
          value: channel,
        })),
      },
      {
        key: 'status',
        label: this.i18n.instant('notifications.filters.status'),
        options: NOTIFICATION_STATUSES.map((status) => ({
          label: statuses[status] ?? status,
          value: status,
        })),
      },
    ];
  });

  ngOnInit(): void {
    this.list = new ListPageController<MyNotification, NotificationInboxFilters>(
      {
        filters: NOTIFICATION_INBOX_FILTER_SPEC,
        fetch: (query) => this.api.listMine(query),
      },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
    );
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  detailLink(row: MyNotification): (string | number)[] {
    return ['/notifications/inbox', row.id];
  }

  formatDate(value: string | null | undefined): string {
    return formatBackendUtcDateTime(value, this.locale, 'medium', this.dash());
  }

  dismiss(row: MyNotification): void {
    if (this.markingId() !== null || this.markingAll()) return;

    this.markingId.set(row.id);
    this.api.dismissMine(row.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.markingId.set(null);
          this.list.retry();
          this.transport.refresh();
        },
        error: (error: ApiError) => {
          this.markingId.set(null);
          this.toast.error(error.message || 'errors.generic');
        },
      });
  }

  markAsRead(row: MyNotification): void {
    if (row.is_read || this.markingId() !== null || this.markingAll()) {
      return;
    }

    this.markingId.set(row.id);
    this.api
      .markMineAsRead(row.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.markingId.set(null);
          // Keeps the header badge in step with the list.
          this.transport.refresh();
          this.list.retry();
        },
        error: (error: ApiError) => {
          this.markingId.set(null);
          this.toast.error(error.message);
        },
      });
  }

  /** Answers how many rows it flipped, which is worth reporting back. */
  markAllAsRead(): void {
    if (this.markingAll() || this.markingId() !== null || !this.hasUnread()) {
      return;
    }

    this.markingAll.set(true);
    this.api
      .markAllMineAsRead()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.markingAll.set(false);
          this.toast.success('notifications.inbox.allMarkedAsRead');
          this.transport.refresh();
          this.list.retry();
        },
        error: (error: ApiError) => {
          this.markingAll.set(false);
          this.toast.error(error.message);
        },
      });
  }
}
