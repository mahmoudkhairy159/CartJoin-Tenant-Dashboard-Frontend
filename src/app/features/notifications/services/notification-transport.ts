import { onDashboardLanguageChange } from '@cartjoin/dashboard-core';
import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, Signal, computed, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { MyNotification } from '../models/notification.model';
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

  private readonly rows = signal<readonly MyNotification[]>([]);
  private readonly state = signal<NotificationTransportStatus>('idle');
  private readonly isPaused = signal(false);

  readonly notifications = this.rows.asReadonly();
  readonly status = this.state.asReadonly();
  readonly paused = this.isPaused.asReadonly();

  /**
   * Derived from the loaded page, not from a separate counter: no endpoint
   * returns an unread total, and inventing one from `pagination.total` would
   * count read rows too.
   */
  readonly unreadCount = computed(() => this.rows().filter((row) => !row.is_read).length);

  private timer: ReturnType<typeof setInterval> | null = null;
  private request: Subscription | null = null;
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
    this.isPaused.set(false);
  }

  refresh(): void {
    if (!this.running) {
      return;
    }
    this.fetch();
  }

  /**
   * Optimistic: the row is flipped locally the moment the request is issued, so
   * the badge drops immediately. A failure re-fetches rather than trying to undo
   * the flip, which keeps the displayed state server-authoritative.
   */
  markAsRead(id: number): void {
    const target = this.rows().find((row) => row.id === id);
    if (!target || target.is_read) {
      return;
    }

    this.patchRow(id, { is_read: true });

    this.api.markMineAsRead(id).subscribe({
      error: () => this.refresh(),
    });
  }

  markAllAsRead(): void {
    if (this.unreadCount() === 0) {
      return;
    }

    this.rows.update((rows) => rows.map((row) => (row.is_read ? row : { ...row, is_read: true })));

    this.api.markAllMineAsRead().subscribe({
      error: () => this.refresh(),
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
    // A slow poll must not stack behind the next tick, and a late response must
    // never replace a newer one.
    this.cancelRequest();
    this.state.set(this.rows().length ? this.state() : 'loading');

    this.request = this.api
      .listMine({ page: 1, per_page: NOTIFICATION_BELL_PAGE_SIZE }, { background: true })
      .subscribe({
        next: (page) => {
          this.rows.set(page?.items ?? []);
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
