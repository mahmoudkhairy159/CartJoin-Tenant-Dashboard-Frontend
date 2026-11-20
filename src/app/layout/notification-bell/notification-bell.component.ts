import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { MyNotification } from '@features/notifications/models/notification.model';
import { PollingNotificationTransport } from '@features/notifications/services/notification-transport';
import { SkeletonComponent } from '@shared/components/skeleton/skeleton.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';

/**
 * Tagus `common/header` notification dropdown, ported: the circular icon
 * button, the `.menu-dropdown` panel with `.menu-header` / `.menu-body` /
 * `.menu-footer`, and the per-row `.title` block. Tagus's demo avatars and
 * fake rows are not ported — the panel is filled from `GET /me/notifications`
 * or shows a real empty state.
 *
 * The badge is fed by the polling {@link NotificationTransport}, which pauses
 * whenever the document is hidden and never lights the global loading bar.
 *
 * **No permission gate anywhere on this control.** The `/me/*` routes carry no
 * `permission:` middleware, so every authenticated admin has a bell — gating it
 * on `notifications.show` would hide an operator's own messages from them.
 */
@Component({
  selector: 'app-notification-bell',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatMenuModule,
    RouterLink,
    TranslatePipe,
    LocalDateTimePipe,
    SkeletonComponent,
  ],
  template: `
    <button
      type="button"
      mat-icon-button
      class="btn p-0 border-none rounded-circle position-relative"
      [matMenuTriggerFor]="notificationMenu"
      [attr.aria-label]="
        unreadCount() > 0
          ? ('nav.notificationsWithCount' | translate: { count: unreadCount() })
          : ('nav.notifications' | translate)
      "
      data-testid="notification-bell"
      (menuOpened)="transport.refresh()"
    >
      <i class="ri-notification-3-line" aria-hidden="true"></i>
      @if (unreadCount() > 0) {
        <span class="notification-bell__badge" data-testid="notification-bell-badge">
          <bdi dir="ltr">{{ badgeText() }}</bdi>
        </span>
      }
    </button>

    <mat-menu
      class="menu-dropdown notification-bell-menu"
      #notificationMenu="matMenu"
      xPosition="before"
    >
      <div class="menu-header d-flex align-items-center justify-content-space-between">
        <h5 class="m-0">{{ 'nav.notifications' | translate }}</h5>
        @if (unreadCount() > 0) {
          <button
            type="button"
            class="notification-bell__mark-all"
            data-testid="notification-bell-mark-all"
            (click)="markAllAsRead($event)"
          >
            {{ 'notifications.inbox.markAllAsRead' | translate }}
          </button>
        }
      </div>

      <ul class="menu-body">
        @if (loadingFirstPage()) {
          <li
            class="position-relative notification-bell__loading"
            data-testid="notification-bell-loading"
          >
            <app-skeleton [repeat]="3" />
          </li>
        } @else {
          @for (row of rows(); track row.id) {
            <li class="position-relative">
              <button
                type="button"
                class="notification-bell__row"
                [class.is-unread]="!row.is_read"
                (click)="markAsRead(row, $event)"
              >
                <span class="title">
                  <h6>
                    <bdi dir="auto">{{ row.title }}</bdi>
                  </h6>
                  <span class="notification-bell__message" dir="auto">{{ row.message }}</span>
                  @if (row.created_at) {
                    <span class="notification-bell__time">
                      <bdi dir="ltr">{{ row.created_at | localDateTime }}</bdi>
                    </span>
                  }
                </span>
              </button>
            </li>
          } @empty {
            <li class="position-relative">
              <div class="title">
                <h6>{{ 'nav.noNotifications' | translate }}</h6>
              </div>
            </li>
          }
        }
      </ul>

      <div class="menu-footer">
        <a routerLink="/notifications/inbox" class="fw-medium position-relative">
          {{ 'notifications.inbox.viewAll' | translate }}
          <i class="ri-arrow-right-s-line" aria-hidden="true"></i>
        </a>
      </div>
    </mat-menu>
  `,
  styles: `
    :host {
      display: inline-block;
    }

    .notification-bell__badge {
      position: absolute;
      inset-block-start: 2px;
      inset-inline-end: 2px;
      min-width: 16px;
      height: 16px;
      padding: 0 4px;
      border-radius: var(--appRadiusBadge);
      background-color: var(--appDangerFillColor);
      color: var(--appOnPrimaryColor);
      font-size: var(--cj-text-xs);
      font-weight: 500;
      line-height: 16px;
      text-align: center;
    }

    .notification-bell__loading {
      padding-block: 4px;
    }

    .notification-bell__row {
      display: block;
      width: 100%;
      padding: 0;
      border: 0;
      background: transparent;
      text-align: start;
      cursor: pointer;
    }

    .notification-bell__row:focus-visible {
      outline: 2px solid var(--heraBlueColor);
      outline-offset: 2px;
      border-radius: 6px;
    }

    .notification-bell__row.is-unread h6 {
      font-weight: 500;
    }

    .notification-bell__message,
    .notification-bell__time {
      display: block;
      overflow: hidden;
      color: var(--paragraphColor);
      font-size: var(--cj-text-xs);
      line-height: 1.6;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .notification-bell__time {
      opacity: 0.8;
    }

    .notification-bell__mark-all {
      border: 0;
      background: transparent;
      color: var(--heraBlueColor);
      font-size: var(--cj-text-xs);
      font-weight: 500;
      cursor: pointer;
    }

    .notification-bell__mark-all:focus-visible {
      outline: 2px solid var(--heraBlueColor);
      outline-offset: 2px;
      border-radius: 4px;
    }
  `,
})
export class NotificationBellComponent implements OnInit {
  readonly transport = inject(PollingNotificationTransport);
  private readonly destroyRef = inject(DestroyRef);

  readonly rows = this.transport.notifications;
  readonly unreadCount = this.transport.unreadCount;

  /** Caps the badge so a long backlog cannot widen the header icon. */
  readonly badgeText = computed(() => (this.unreadCount() > 9 ? '9+' : String(this.unreadCount())));

  /**
   * True until the first page has answered. Showing the empty state meanwhile
   * told the operator they had no notifications before anyone had checked.
   */
  readonly loadingFirstPage = computed(
    () => this.transport.status() === 'loading' && this.rows().length === 0,
  );

  ngOnInit(): void {
    this.transport.start();
    // The transport is root-scoped so the badge survives navigation, but it
    // must not keep polling once the shell that shows it is gone.
    this.destroyRef.onDestroy(() => this.transport.stop());
  }

  markAsRead(row: MyNotification, event: Event): void {
    event.stopPropagation();
    this.transport.markAsRead(row.id);
  }

  markAllAsRead(event: Event): void {
    event.stopPropagation();
    this.transport.markAllAsRead();
  }
}
