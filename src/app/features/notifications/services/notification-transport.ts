import { onDashboardLanguageChange } from '@cartjoin/dashboard-core';
import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, Signal, inject, signal } from '@angular/core';
import { Observable, Subscription, finalize } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { MyNotification, NotificationUnreadCount } from '../models/notification.model';
import { NOTIFICATION_BELL_PAGE_SIZE } from '../models/notification-filters.model';
import { NotificationsApiService } from './notifications-api.service';

export type NotificationTransportStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * The seam plan §9.2 reserves for realtime.
 *
 * As of the 2026-09-04 re-verification there are **zero** `ShouldBroadcast`
 * events anywhere in the backend. Pusher is installed and is the configured
 * default broadcaster, but nothing ever broadcasts, so a socket client would
 * connect to a channel that never receives a message. Polling is therefore not
 * a placeholder — it is the only implementation the contract supports, and the
 * interface exists so the eventual swap is one provider line rather than a
 * rewrite of the bell and the inbox.
 */
export interface NotificationTransport {
  /** The most recent page of the signed-in admin's own inbox. */
  readonly notifications: Signal<readonly MyNotification[]>;
  readonly unreadCount: Signal<number>;
  readonly status: Signal<NotificationTransportStatus>;
  /** True while paused because the document is hidden. */
  readonly paused: Signal<boolean>;
  start(): void;
  stop(): void;
  /** Fetches once, out of band with the schedule (used by the bell on open). */
  refresh(): void;
  markAsRead(id: number): void;
  markAllAsRead(): void;
}

/**
 * One minute. Long enough that an idle dashboard costs one request a minute,
 * short enough that the bell is not visibly stale; the bell also refreshes on
 * open and on tab focus, which is what makes the interval itself uncritical.
 */
export const NOTIFICATION_POLL_INTERVAL_MS = 60_000;

/**
 * Polling `NotificationTransport`.
 *
 * Three behaviours matter and are each covered by a spec:
 *
 * 1. **It pauses while the document is hidden.** A backgrounded tab left open
 *    overnight would otherwise issue ~500 pointless requests. `visibilitychange`
 *    clears the timer and cancels any in-flight request; returning to the tab
 *    refreshes immediately and restarts the schedule, so the operator never
 *    waits out a tick they did not see.
 * 2. **It never touches the global loading bar.** Every poll rides
 *    `SKIP_GLOBAL_LOADING` (see `listMine(..., { background: true })`), so the
 *    top progress bar stays reserved for work the operator actually initiated.
 * 3. **It cannot outlive its injector.** `DestroyRef` stops the timer, drops the
 *    listener and unsubscribes, so a torn-down test or a hot reload leaves
 *    nothing running.
 *
 * A failed poll is swallowed into `status = 'error'` and the schedule keeps
 * running: a transient 500 on a background refresh must not toast the operator
 * or stop the bell from recovering on the next tick. A 401 is the auth
 * interceptor's business, not this service's.
 */
@Injectable({ providedIn: 'root' })
export class PollingNotificationTransport implements NotificationTransport {
  private readonly api = inject(NotificationsApiService);
  private readonly document = inject(DOCUMENT);
  private readonly toast = inject(ToastService);

  private readonly rows = signal<readonly MyNotification[]>([]);
  private readonly state = signal<NotificationTransportStatus>('idle');
  private readonly isPaused = signal(false);
  private readonly totalUnread = signal(0);

  readonly notifications = this.rows.asReadonly();
  readonly status = this.state.asReadonly();
  readonly paused = this.isPaused.asReadonly();

  readonly unreadCount = this.totalUnread.asReadonly();

  private timer: ReturnType<typeof setInterval> | null = null;
  private request: Subscription | null = null;
  private mutation: Subscription | null = null;
  private running = false;
  private readonly onVisibilityChange = (): void => this.syncWithVisibility();

  constructor() {
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => this.stop());
    destroyRef.onDestroy(onDashboardLanguageChange(() => this.refresh()));
  }

  start(): void {
    if (this.running) {
      return;
    }

    this.running = true;
    this.document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.syncWithVisibility();
  }

  stop(): void {
    this.running = false;
    this.document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.clearTimer();
    this.cancelRequest();
    this.mutation?.unsubscribe();
    this.mutation = null;
    this.rows.set([]);
    this.totalUnread.set(0);
    this.state.set('idle');
    this.isPaused.set(false);
  }

  refresh(): void {
    if (!this.running) {
      return;
    }
    this.fetch();
  }

  markAsRead(id: number): void {
    const target = this.rows().find((row) => row.id === id);
    if (!target || target.is_read) return;

    this.acknowledge(this.api.markMineAsRead(id), () => this.patchRow(id, { is_read: true }));
  }

  markAllAsRead(): void {
    if (this.unreadCount() === 0) return;

    this.acknowledge(this.api.markAllMineAsRead(), () =>
      this.rows.update((rows) => rows.map((row) => (row.is_read ? row : { ...row, is_read: true }))),
    );
  }

  private acknowledge(
    request: Observable<Partial<NotificationUnreadCount> | undefined>,
    updateRows: () => void,
  ): void {
    if (this.mutation && !this.mutation.closed) return;
    this.cancelRequest();
    this.mutation = request.pipe(finalize(() => {
      this.mutation = null;
      this.refresh();
    })).subscribe({
      next: (result) => {
        updateRows();
        if (typeof result?.unread_count === 'number') this.totalUnread.set(result.unread_count);
      },
      error: (error: ApiError) => this.toast.error(error.message || 'errors.generic'),
    });
  }

  /**
   * A hidden document pauses; a visible one resumes with an immediate fetch.
   * Called on `start()` too, so a transport started in a background tab never
   * fires a first request either.
   */
  private syncWithVisibility(): void {
    if (!this.running) {
      return;
    }

    if (this.document.visibilityState === 'hidden') {
      this.isPaused.set(true);
      this.clearTimer();
      this.cancelRequest();
      return;
    }

    this.isPaused.set(false);
    this.fetch();
    this.scheduleTimer();
  }

  private scheduleTimer(): void {
    this.clearTimer();
    this.timer = setInterval(() => this.fetch(), NOTIFICATION_POLL_INTERVAL_MS);
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private cancelRequest(): void {
    this.request?.unsubscribe();
    this.request = null;
  }

  private fetch(): void {
    if (this.mutation && !this.mutation.closed) return;
    // A slow poll must not stack behind the next tick, and a late response must
    // never replace a newer one.
    this.cancelRequest();
    this.state.set(this.rows().length ? this.state() : 'loading');

    this.request = this.api
      .listMine({ page: 1, per_page: NOTIFICATION_BELL_PAGE_SIZE }, { background: true })
      .subscribe({
        next: (page) => {
          const rows = page?.items ?? [];
          this.rows.set(rows);
          this.totalUnread.set(page?.unread_count ?? rows.filter((row) => !row.is_read).length);
          this.state.set('ready');
        },
        error: (_error: ApiError) => {
          // Deliberately silent: a background refresh is not something the
          // operator asked for, so it does not get to interrupt them.
          this.state.set('error');
        },
      });
  }

  private patchRow(id: number, patch: Partial<MyNotification>): void {
    this.rows.update((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }
}
